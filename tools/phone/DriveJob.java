package com.livegreen.preview;

import android.app.job.*;
import android.content.*;
import android.webkit.JavascriptInterface;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.UUID;


// One pending encrypted snapshot. Later edits replace it without moving the deadline.
public final class DriveJob extends JobService {
    private static final int ID = 7842;
    private static final long DAY = 86400000L;
    private static final Object lock = new Object();
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("drive", MODE_PRIVATE);
    }
    private static File file(Context c, String name) {
        return new File(c.getFilesDir(), name);
    }
    private static void schedule(Context c, boolean now) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        if (!now && scheduler.getPendingJob(ID) != null) return;
        long delay = prefs(c).getLong("last",0) + DAY - System.currentTimeMillis();
        JobInfo job = new JobInfo.Builder(ID,new ComponentName(c,DriveJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
            .setMinimumLatency(now ? 0 : Math.max(0,Math.min(delay,DAY)))
            .setBackoffCriteria(300000,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build();
        if (scheduler.schedule(job)!=JobScheduler.RESULT_SUCCESS) throw new IllegalStateException();
    }

    public static final class Bridge {
        private final Context context;
        private final SharedPreferences state;
        private final File temp;
        public Bridge(Context c) {
            context=c.getApplicationContext();
            state=prefs(context);
            temp=file(context,"drive.tmp");
        }
        @JavascriptInterface public boolean enabled(){ return state.contains("url"); }
        @JavascriptInterface public String status(){
            synchronized(lock){
                return state.getLong("last",0)+"|"+state.getString("message","")+"|"+state.getString("phase","");
            }
        }
        @JavascriptInterface public boolean connect(String url,String token){
            synchronized(lock){
                if(enabled() || !url.matches("https://script[.]google[.]com/macros/s/[A-Za-z0-9_-]{20,256}/exec")
                    || !token.matches("[a-f0-9]{64}")) return false;
                return state.edit().putString("url",url).putString("token",token).commit();
            }
        }
        @JavascriptInterface public void disable(){
            synchronized(lock){
                state.edit().clear().commit();
                context.getSystemService(JobScheduler.class).cancel(ID);
                file(context,"drive.pending").delete();
                temp.delete();
            }
        }
        @JavascriptInterface public boolean append(String data,boolean first){
            if(!enabled() || data.length()>32768) return false;
            try(FileOutputStream out=new FileOutputStream(temp,!first)){
                if(temp.length()+data.length()>32*1024*1024) return false;
                out.write(data.getBytes("US-ASCII"));
                return true;
            } catch(Exception e){ return false; }
        }
        @JavascriptInterface public boolean queue(boolean now){
            synchronized(lock){
                String phase=state.getString("phase","");
                if(now && ("queued".equals(phase) || "uploading".equals(phase)))return false;
                boolean immediate=now || state.getBoolean("immediate",false);
                if(!enabled() || temp.length()<72 || !temp.renameTo(file(context,"drive.pending"))) return false;
                state.edit().putString("id",UUID.randomUUID().toString())
                    .putBoolean("immediate",immediate)
                    .putString("phase",immediate?"queued":"scheduled")
                    .putString("message",immediate?"Waiting for Android and a network connection. You can leave this screen.":"Changes saved locally. Android will upload them at the next scheduled backup.").commit();
                try { schedule(context,now); return true; }
                catch(Exception e){
                    state.edit().putString("phase","error").putString("message","Could not schedule backup. Try again.").commit();
                    return false;
                }
            }
        }
    }

    private volatile Thread active;
    @Override public boolean onStartJob(JobParameters params){
        active=new Thread(()->runUpload(params));
        active.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){
        Thread t=active;
        active=null;
        if(t!=null)t.interrupt();
        synchronized(lock){
            SharedPreferences p=prefs(this);
            if("uploading".equals(p.getString("phase","")))
                p.edit().putString("phase","retry").putString("message","Upload interrupted. Android will retry automatically.").apply();
        }
        return true;
    }
    private void runUpload(JobParameters params){
        SharedPreferences p=prefs(this);
        File pending=file(this,"drive.pending");
        String id="";
        boolean success=false;
        try {
            String url,token;
            FileInputStream source;
            synchronized(lock){
                if(active!=Thread.currentThread())return;
                id=p.getString("id","");
                url=p.getString("url","");
                token=p.getString("token","");
                source=new FileInputStream(pending);
                p.edit().putString("phase","uploading").putString("message","Uploading encrypted backup…").apply();
            }
            try(InputStream in=source){
                success=upload(url,token,id,in);
            }
        } catch(Exception ignored){ /* Credentials and payloads must never enter logs. */ }
        synchronized(lock){
            if(active!=Thread.currentThread())return;
            active=null;
            boolean same=id.equals(p.getString("id",""));
            if(same && success){
                p.edit().putLong("last",System.currentTimeMillis()).remove("id").remove("immediate").putString("phase","success")
                    .putString("message","Drive confirmed the file. New changes will queue automatically.").commit();
                pending.delete();
            } else if(same && p.contains("url")){
                p.edit().putString("phase","retry").putString("message","Upload failed. Check the URL, key and Drive space. Android will retry.").apply();
            }
            jobFinished(params,p.contains("id"));
        }
    }
    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(20000);
        c.setReadTimeout(90000);
        return c;
    }
    private static boolean upload(String url,String token,String id,InputStream in) throws Exception {
        HttpURLConnection c=open(url);
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        try {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type","text/plain; charset=utf-8");
            byte[] prefix=(token+"\n"+id+"\n").getBytes("UTF-8");
            c.setFixedLengthStreamingMode(prefix.length+in.available());
            try(OutputStream out=new BufferedOutputStream(c.getOutputStream())){
                out.write(prefix);
                byte[] buffer=new byte[32768];
                int n;
                while((n=in.read(buffer))!=-1){
                    if(Thread.currentThread().isInterrupted())return false;
                    hash.update(buffer,0,n);
                    out.write(buffer,0,n);
                }
            }
            if(c.getResponseCode()==302 || c.getResponseCode()==303){
                String location=c.getHeaderField("Location");
                if(!location.startsWith("https://script.googleusercontent.com/"))return false;
                c.disconnect();
                c=open(location);
            }
            if(c.getResponseCode()!=200)return false;
            try(InputStream response=c.getInputStream()){
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                int b;
                while((b=response.read())!=-1 && bytes.size()<1024)bytes.write(b);
                return (id+":"+Base64.encodeToString(hash.digest(),Base64.NO_WRAP)).equals(bytes.toString("UTF-8"));
            }
        } finally { c.disconnect(); }
    }
}
