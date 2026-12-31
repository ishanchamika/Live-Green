package com.livegreen.photos;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;

public class PhotoActivity extends Activity {
    private static final int PICK = 310, CAPTURE = 311, RECOVERY = 312;
    private ValueCallback<Uri[]> pending;
    private Uri capture;
    private BackupWriter writer;
    private WebView shop;
    private boolean backPending;

    @Override public void onBackPressed() {
        if (backPending) return;
        if (shop == null) { super.onBackPressed(); return; }
        backPending = true;
        shop.evaluateJavascript("window.dispatchEvent(new Event('livegreenback',{cancelable:true}))", result -> {
            backPending = false;
            if (isFinishing() || isDestroyed() || "false".equals(result)) return;
            if (shop.canGoBack()) shop.goBack();
            else finish();
        });
    }

    protected void enablePhotos(WebView view, String origin) {
        shop = view;
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::onBackPressed);
        }
        writer=new BackupWriter(this,view,origin);
        view.addJavascriptInterface(writer,"LiveGreenBackup");
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (web.getUrl() == null || !web.getUrl().startsWith(origin) || pending != null) return false;
                pending = callback;
                try {
                    boolean image=false;
                    for(String type:params.getAcceptTypes()) if(type.startsWith("image/")) image=true;
                    if(!image) {
                        Intent file = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                        boolean multiple = params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                        file.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
                        startActivityForResult(file, multiple ? RECOVERY : PICK);
                    } else if (params.isCaptureEnabled()) {
                        capture = PhotoProvider.newCapture(PhotoActivity.this);
                        Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        camera.putExtra(MediaStore.EXTRA_OUTPUT, capture);
                        camera.setClipData(ClipData.newRawUri("Product photo", capture));
                        camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(camera, CAPTURE);
                    } else {
                        Intent gallery = new Intent(Build.VERSION.SDK_INT >= 33
                            ? MediaStore.ACTION_PICK_IMAGES : Intent.ACTION_OPEN_DOCUMENT);
                        gallery.setType("image/*");
                        if (Build.VERSION.SDK_INT < 33) gallery.addCategory(Intent.CATEGORY_OPENABLE);
                        startActivityForResult(gallery, PICK);
                    }
                } catch (Exception error) {
                    finishPhoto(null);
                    Toast.makeText(PhotoActivity.this, "Cannot open the camera or gallery on this device.", Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request==BackupWriter.SAVE) {
            writer.selected(result==RESULT_OK && data!=null?data.getData():null);
            return;
        }
        if (pending == null || (request != PICK && request != CAPTURE && request != RECOVERY)) return;
        Uri selected = null;
        if (result == RESULT_OK) {
            if (request == CAPTURE) selected = capture;
            else if (request == RECOVERY && data != null && data.getClipData() != null) {
                ClipData clip = data.getClipData();
                Uri[] files = new Uri[clip.getItemCount()];
                for (int i = 0; i < files.length; i++) {
                    Uri uri = clip.getItemAt(i).getUri();
                    if (uri == null || !"content".equals(uri.getScheme())) {
                        finishPhoto(null);
                        return;
                    }
                    files[i] = uri;
                }
                ValueCallback<Uri[]> resultCallback = pending;
                pending = null;
                resultCallback.onReceiveValue(files);
                return;
            }
            else if (data != null && data.getData() != null && "content".equals(data.getData().getScheme()))
                selected = data.getData();
        }
        finishPhoto(selected);
    }

    private void finishPhoto(Uri uri) {
        if (capture != null) {
            revokeUriPermission(capture, Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            capture = null;
        }
        ValueCallback<Uri[]> result = pending;
        pending = null;
        result.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }
}