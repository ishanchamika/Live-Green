package com.livegreen.photos;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.UUID;

// Only the current private capture file is addressable. No caller-provided file paths.
public class PhotoProvider extends ContentProvider {
    private static Uri current;
    private static File file(Context context) { return new File(context.getCacheDir(), "capture.jpg"); }

    public static Uri newCapture(Context context) throws IOException {
        try (FileOutputStream output = new FileOutputStream(file(context))) { output.flush(); }
        current = Uri.parse("content://" + context.getPackageName() + ".photos/" + UUID.randomUUID() + ".jpg");
        Uri issued = current;
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            if (issued.equals(current)) {
                current = null;
                file(context).delete();
            }
        }, 15 * 60 * 1000L);
        return current;
    }

    @Override public boolean onCreate() { file(getContext()).delete(); return true; }
    @Override public String getType(Uri uri) { return uri.equals(current) ? "image/jpeg" : null; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!uri.equals(current)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] projection,String condition,String[] args,String order) {
        if (!uri.equals(current)) return null;
        String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(cols);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String col : cols) {
            if (OpenableColumns.DISPLAY_NAME.equals(col)) row.add("product.jpg");
            else if (OpenableColumns.SIZE.equals(col)) row.add(file(getContext()).length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public int delete(Uri uri,String where,String[] args) { return 0; }
    @Override public int update(Uri uri,ContentValues values,String where,String[] args) { return 0; }
    @Override public Uri insert(Uri uri,ContentValues values) { throw new UnsupportedOperationException(); }
}