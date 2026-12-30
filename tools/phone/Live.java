package com.livegreen.live;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;

public class MainActivity extends com.livegreen.photos.PhotoActivity {
    private static final String ORIGIN = "http://localhost:8123/";
    private WebView view;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        setContentView(view);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
        });
        enablePhotos(view, ORIGIN);
        view.loadUrl(ORIGIN);
    }

    @Override public void onBackPressed() {
        if (view.canGoBack()) view.goBack();
        else super.onBackPressed();
    }
}
