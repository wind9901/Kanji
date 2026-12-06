package com.wind9901.kanjinote;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView web;
    static final String PDF_DIR = "かんじノート";

    /** 給網頁用的儲存介面：一般設定存 SharedPreferences；每天的書寫紀錄（kanjinote-rv-*）存成檔案、永久保留 */
    static class Store {
        private final Context ctx;
        private final SharedPreferences prefs;
        Store(Context c) { ctx = c; prefs = c.getSharedPreferences("kanjinote", MODE_PRIVATE); }

        private File rvFile(String key) {
            File dir = new File(ctx.getFilesDir(), "rv");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, key.replaceAll("[^A-Za-z0-9_-]", "_") + ".json");
        }

        @JavascriptInterface public String get(String key) {
            if (key.startsWith("kanjinote-rv-")) {
                File f = rvFile(key);
                if (!f.exists()) {
                    // 舊版存在 SharedPreferences：搬到檔案
                    String old = prefs.getString(key, null);
                    if (old != null) { set(key, old); prefs.edit().remove(key).apply(); }
                    return old;
                }
                try (FileInputStream in = new FileInputStream(f)) {
                    byte[] b = new byte[(int) f.length()];
                    int n = 0; while (n < b.length) { int r = in.read(b, n, b.length - n); if (r < 0) break; n += r; }
                    return new String(b, 0, n, StandardCharsets.UTF_8);
                } catch (Exception e) { return null; }
            }
            return prefs.getString(key, null);
        }

        @JavascriptInterface public void set(String key, String value) {
            if (key.startsWith("kanjinote-rv-")) {
                File f = rvFile(key);
                if (value == null) { f.delete(); return; }
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(value.getBytes(StandardCharsets.UTF_8)); }
                catch (Exception ignored) {}
                return;
            }
            if (value == null) prefs.edit().remove(key).apply(); else prefs.edit().putString(key, value).apply();
        }

        /** 存 PDF 到「Documents/かんじノート」，同名檔案覆蓋。回傳顯示用的位置，失敗回傳空字串 */
        @JavascriptInterface public String savePdf(String name, String base64) {
            byte[] data;
            try { data = Base64.decode(base64, Base64.DEFAULT); } catch (Exception e) { return ""; }
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    Uri uri = findPdf(name);
                    ContentResolver cr = ctx.getContentResolver();
                    if (uri == null) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                        v.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOCUMENTS + "/" + PDF_DIR);
                        uri = cr.insert(MediaStore.Files.getContentUri("external"), v);
                    }
                    if (uri == null) return "";
                    try (OutputStream out = cr.openOutputStream(uri, "wt")) { out.write(data); }
                    return "Documents/" + PDF_DIR + "/" + name;
                } else {
                    File dir = new File(ctx.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS), PDF_DIR);
                    if (!dir.exists()) dir.mkdirs();
                    File f = new File(dir, name);
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
                    return f.getAbsolutePath();
                }
            } catch (Exception e) { return ""; }
        }

        private Uri findPdf(String name) {
            if (Build.VERSION.SDK_INT < 29) return null;
            Uri base = MediaStore.Files.getContentUri("external");
            String sel = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
            String[] args = { name, Environment.DIRECTORY_DOCUMENTS + "/" + PDF_DIR + "/" };
            try (Cursor c = ctx.getContentResolver().query(base, new String[]{ MediaStore.MediaColumns._ID }, sel, args, null)) {
                if (c != null && c.moveToFirst()) return Uri.withAppendedPath(base, String.valueOf(c.getLong(0)));
            } catch (Exception ignored) {}
            return null;
        }

        /** 用其他 App（Boox 內建 PDF 閱讀器等）開啟 */
        @JavascriptInterface public boolean openPdf(String name) {
            Uri uri = findPdf(name);
            if (uri == null) return false;
            try {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/pdf");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Store(this), "AndroidStore");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.appBack && window.appBack()) ? 'y' : 'n'", v -> {
            if (v == null || !v.contains("y")) finish();
        });
    }

    @Override
    protected void onPause() {
        // 離開 App 時讓網頁有機會更新今天的 PDF
        web.evaluateJavascript("window.autoPdfNow && autoPdfNow()", null);
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }
}
