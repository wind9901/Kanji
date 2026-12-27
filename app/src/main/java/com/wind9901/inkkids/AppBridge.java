package com.wind9901.inkkids;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/** 給網頁用的裝置功能，在 JavaScript 裡叫 window.AndroidApp。方法會在 WebView 的背景執行緒被呼叫。 */
class AppBridge {
    private static final String TAG = "InkKids";
    /** PDF 放在 Documents 底下的這個資料夾 */
    private static final String FOLDER = Environment.DIRECTORY_DOCUMENTS + "/Kanji";
    private static final Uri FILES = MediaStore.Files.getContentUri("external");

    private final Activity activity;
    private final TextToSpeech tts;
    private volatile boolean ttsReady;

    AppBridge(Activity activity) {
        this.activity = activity;
        tts = new TextToSpeech(activity, status -> ttsReady = status == TextToSpeech.SUCCESS);
    }

    void close() {
        tts.shutdown();
    }

    @JavascriptInterface
    public String version() {
        return BuildConfig.VERSION_NAME;
    }

    /** 用日文念出來。成功回傳空字串，還沒準備好回傳 "wait"，沒有日文語音回傳 "voice"。 */
    @JavascriptInterface
    public String speak(String text, double rate) {
        if (!ttsReady) {
            return "wait";
        }
        if (tts.setLanguage(Locale.JAPAN) < TextToSpeech.LANG_AVAILABLE) {
            return "voice";
        }
        tts.setSpeechRate((float) rate);
        return tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "say") == TextToSpeech.SUCCESS
                ? "" : "voice";
    }

    /** 存成 Documents/Kanji 裡的 PDF，同名的檔案會被新內容蓋掉。 */
    @JavascriptInterface
    public boolean savePdf(String name, String base64) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                saveToMediaStore(name, data);
            } else {
                saveToFile(name, data);
            }
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "savePdf failed", e);
            return false;
        }
    }

    @JavascriptInterface
    public boolean openPdf(String name) {
        Uri uri = find(name);
        if (uri == null) {
            return false;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/pdf")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return start(intent);
    }

    /** 打開系統的分享選單，可以選 Google 雲端硬碟。 */
    @JavascriptInterface
    public boolean sharePdf(String name) {
        Uri uri = find(name);
        if (uri == null) {
            return false;
        }
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType("application/pdf")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_TITLE, name)
                .putExtra(Intent.EXTRA_SUBJECT, name)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(ClipData.newRawUri(name, uri));
        return start(Intent.createChooser(send, name));
    }

    private boolean start(Intent intent) {
        try {
            activity.startActivity(intent);
            return true;
        } catch (RuntimeException e) {
            Log.w(TAG, "no app for " + intent.getAction(), e);
            return false;
        }
    }

    private void saveToMediaStore(String name, byte[] data) throws IOException {
        ContentResolver resolver = activity.getContentResolver();
        Uri old = find(name);
        if (old != null && write(resolver, old, data)) {
            return;
        }
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER);
        Uri uri = resolver.insert(FILES, values);
        if (uri == null || !write(resolver, uri, data)) {
            throw new IOException("cannot write " + name);
        }
    }

    /** 檔案被使用者刪掉，或屬於上一次安裝時，寫入會失敗；這時回傳 false，由呼叫端另建新檔。 */
    private static boolean write(ContentResolver resolver, Uri uri, byte[] data) {
        try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
            if (out == null) {
                return false;
            }
            out.write(data);
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "write failed: " + uri, e);
            return false;
        }
    }

    private void saveToFile(String name, byte[] data) throws IOException {
        File folder = new File(Environment.getExternalStorageDirectory(), FOLDER);
        if (!folder.isDirectory() && !folder.mkdirs()) {
            throw new IOException("cannot create " + folder);
        }
        File file = new File(folder, name);
        try (OutputStream out = new FileOutputStream(file)) {
            out.write(data);
        }
        if (find(name) == null) {
            // 登記到 MediaStore，才有 content:// 網址可以開啟和分享
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DATA, file.getPath());
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
            activity.getContentResolver().insert(FILES, values);
        }
    }

    private Uri find(String name) {
        String where;
        String[] args;
        if (Build.VERSION.SDK_INT >= 29) {
            where = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                    + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
            args = new String[]{name, FOLDER + "/"};
        } else {
            where = MediaStore.MediaColumns.DATA + "=?";
            args = new String[]{new File(
                    new File(Environment.getExternalStorageDirectory(), FOLDER), name).getPath()};
        }
        try (Cursor cursor = activity.getContentResolver().query(FILES,
                new String[]{MediaStore.MediaColumns._ID}, where, args,
                MediaStore.MediaColumns._ID + " DESC")) {
            return cursor != null && cursor.moveToFirst()
                    ? Uri.withAppendedPath(FILES, cursor.getString(0)) : null;
        } catch (RuntimeException e) {
            Log.w(TAG, "find failed: " + name, e);
            return null;
        }
    }
}
