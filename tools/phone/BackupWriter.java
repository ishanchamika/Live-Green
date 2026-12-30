package com.livegreen.photos;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.*;
import java.security.MessageDigest;

// Only accepts encrypted bytes from the app. The user selects the destination in Android.
public final class BackupWriter {
    static final int SAVE = 512;
    private final Activity host;
    private final WebView web;
    private final String origin;
    private File temp;
    private boolean pending;

    BackupWriter(Activity activity, WebView view, String allowedOrigin) {
        host = activity;
        web = view;
        origin = allowedOrigin;
    }

    @JavascriptInterface public synchronized boolean begin() {
        if (pending) return false;
        try {
            temp = new File(host.getCacheDir(), "encrypted-export.tmp");
            try(FileOutputStream stream = new FileOutputStream(temp)) { stream.flush(); }
            return true;
        } catch (IOException e) { return false; }
    }

    @JavascriptInterface public synchronized boolean append(String chunk) {
        if (pending || temp == null || chunk.length()>65536) return false;
        try (FileOutputStream stream = new FileOutputStream(temp,true)) {
            byte[] bytes = Base64.decode(chunk, Base64.NO_WRAP);
            if(temp.length()+bytes.length>67108864) return false;
            stream.write(bytes);
            return true;
        } catch(Exception e) { return false; }
    }

    @JavascriptInterface public synchronized boolean save(String name) {
        if (pending || temp == null || !name.matches("LiveGreen_[a-zA-Z0-9_-]+[.]livegreen")) return false;
        pending = true;
        host.runOnUiThread(() -> {
            try {
                if(web.getUrl()==null || !web.getUrl().startsWith(origin)) { finish(false); return; }
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                    .putExtra(Intent.EXTRA_TITLE, name);
                host.startActivityForResult(intent,SAVE);
            } catch(Exception e) { finish(false); }
        });
        return true;
    }

    void selected(Uri uri) {
        if (uri==null || !"content".equals(uri.getScheme())) { finish(false); return; }
        new Thread(() -> {
            try {
                MessageDigest source=MessageDigest.getInstance("SHA-256");
                MessageDigest target=MessageDigest.getInstance("SHA-256");
                byte[] buffer=new byte[65536];
                int n;
                try(InputStream in=new FileInputStream(temp);
                    OutputStream out=host.getContentResolver().openOutputStream(uri,"wt")) {
                    while((n=in.read(buffer))!=-1){out.write(buffer,0,n);source.update(buffer,0,n);}
                }
                try(InputStream in=host.getContentResolver().openInputStream(uri)) {
                    while((n=in.read(buffer))!=-1) target.update(buffer,0,n);
                }
                finish(MessageDigest.isEqual(source.digest(),target.digest()));
            } catch(Exception e) { finish(false); }
        }).start();
    }

    private synchronized void finish(boolean ok) {
        pending=false;
        if(temp!=null) temp.delete();
        temp=null;
        host.runOnUiThread(() -> web.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('livegreen-saved',{detail:"+ok+"}))",null));
    }
}