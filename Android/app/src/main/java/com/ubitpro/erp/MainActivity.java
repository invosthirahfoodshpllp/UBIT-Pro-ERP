package com.ubitpro.erp;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.security.MessageDigest;

public class MainActivity extends AppCompatActivity {
    private static final String LIVE_URL = "https://invosthirahfoodshpllp.github.io/UBIT-Pro-ERP/mobile.html";
    private WebView webView;

    public class AndroidBridge {
        @JavascriptInterface
        public String getDeviceId() {
            try {
                String androidId = Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID);
                if (androidId == null || androidId.isEmpty()) androidId = "ubit_android_default";
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                byte[] hash = md.digest(androidId.getBytes("UTF-8"));
                return String.format("MOB:%02X:%02X:%02X:%02X:%02X",
                        hash[0] & 0xFF, hash[1] & 0xFF, hash[2] & 0xFF, hash[3] & 0xFF, hash[4] & 0xFF);
            } catch (Exception e) {
                return "MOB:AA:BB:CC:DD:EE";
            }
        }

        @JavascriptInterface
        public void printPage() {
            runOnUiThread(() -> {
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager != null && webView != null) {
                    PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter("UBIT_Pro_ERP_Document");
                    printManager.print("UBIT Pro ERP Print", adapter, new PrintAttributes.Builder().build());
                }
            });
        }

        @JavascriptInterface
        public void sharePdf(String base64Pdf, String fileName, String title, String text) {
            runOnUiThread(() -> {
                try {
                    byte[] pdfBytes = Base64.decode(base64Pdf, Base64.DEFAULT);
                    File dir = new File(getCacheDir(), "shared_pdfs");
                    if (!dir.exists()) dir.mkdirs();
                    String safeName = (fileName != null && !fileName.isEmpty()) ? fileName : "UBIT_Document.pdf";
                    File pdfFile = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(pdfFile)) {
                        fos.write(pdfBytes);
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", pdfFile);
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("application/pdf");
                    intent.putExtra(Intent.EXTRA_STREAM, uri);
                    if (title != null) intent.putExtra(Intent.EXTRA_SUBJECT, title);
                    if (text != null) intent.putExtra(Intent.EXTRA_TEXT, text);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(intent, title != null ? title : "Share PDF"));
                } catch (Exception ignored) {
                }
            });
        }
    }

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        NetworkInfo active = cm.getActiveNetworkInfo();
        return active != null && active.isConnected();
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setAllowFileAccess(false);
        ws.setSupportZoom(false);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                CookieManager.getInstance().flush();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    loadOfflineScreen();
                }
            }
        });

        if (isNetworkAvailable()) {
            webView.loadUrl(LIVE_URL);
        } else {
            loadOfflineScreen();
        }
    }

    private void loadOfflineScreen() {
        String html = "<html><body style='font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;background:#ebf3fe;margin:0;padding:20px;'>"
                + "<div style='background:#fff;padding:24px;border-radius:16px;text-align:center;max-width:320px;box-shadow:0 6px 20px rgba(0,0,0,0.1);'>"
                + "<div style='font-size:40px;'>📡</div>"
                + "<h2 style='margin:8px 0;font-size:18px;'>Internet Required</h2>"
                + "<p style='color:#667085;font-size:13px;'>UBIT Pro ERP Mobile requires an active internet connection to sync with the cloud server.</p>"
                + "<button onclick=\"location.href='" + LIVE_URL + "'\" style='background:#e11d48;color:#fff;border:none;padding:12px 24px;border-radius:999px;font-weight:700;font-size:14px;'>Retry</button>"
                + "</div></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){ return (window.UbitMobile && typeof window.UbitMobile.handleBack === 'function') ? String(!!window.UbitMobile.handleBack()) : 'false'; })()",
                value -> {
                    if (value == null || !value.contains("true")) {
                        runOnUiThread(() -> {
                            if (webView.canGoBack()) {
                                webView.goBack();
                            } else {
                                MainActivity.super.onBackPressed();
                            }
                        });
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }
}
