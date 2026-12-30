package com.livegreen.preview;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import java.io.*;
public class MainActivity extends com.livegreen.photos.PhotoActivity {
 private WebView view;
 private static final String ORIGIN="https://appassets.androidplatform.net/";
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  view=new WebView(this);
  view.setOnApplyWindowInsetsListener((v,w)->{
    if(android.os.Build.VERSION.SDK_INT>=35){
     android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
     v.setPadding(i.left,i.top,i.right,i.bottom);
    }
    return w;
  });
  setContentView(view);
  WebSettings settings=view.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  view.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
     return !r.getUrl().toString().startsWith(ORIGIN);
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    String path=r.getUrl().getPath();
    if(!r.getUrl().toString().startsWith(ORIGIN)||path==null||path.contains(".."))return new WebResourceResponse("text/plain","UTF-8",null);
    String file=r.isForMainFrame()?"index.html":path.substring(1);
    String mime=file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":file.endsWith(".html")?"text/html":file.endsWith(".svg")?"image/svg+xml":file.endsWith(".png")?"image/png":"application/octet-stream";
    try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(file));}
    catch(IOException e){return null;}
   }
  });
  enablePhotos(view, ORIGIN);
  view.addJavascriptInterface(new DriveJob.Bridge(this),"LiveGreenDrive");
        view.loadUrl(ORIGIN);
 }
 @Override public void onBackPressed(){if(view.canGoBack())view.goBack();else super.onBackPressed();}
}
