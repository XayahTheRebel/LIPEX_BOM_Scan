package studio.lipex.bomscan;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.View;
import android.view.Window;
import android.widget.FrameLayout;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int CAMERA = 1, PICK = 2;
    private WebView web;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> selection;

    private FrameLayout host;
    private void systemBars(boolean light) {
        final int color = light ? 0xfff8fafd : 0xff252c38;
        host.setBackgroundColor(color);
        web.setBackgroundColor(color);
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = window.getInsetsController();
            int flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                      | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (bars != null) bars.setSystemBarsAppearance(light ? flags : 0, flags);
        } else {
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            window.getDecorView().setSystemUiVisibility(light ? flags : 0);
        }
        if (Build.VERSION.SDK_INT < 35) {
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
        }
    }
    private boolean systemLight() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                != Configuration.UI_MODE_NIGHT_YES;
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        host.requestApplyInsets();
        web.evaluateJavascript("window.dispatchEvent(new Event('system-theme'))", null);
    }

    private final class Appearance {
        @JavascriptInterface public boolean cameraGranted() {
            return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        }
        @JavascriptInterface public boolean isSystemLight() { return systemLight(); }
        @JavascriptInterface public void setLight(boolean light) {
            runOnUiThread(() -> { if (!isDestroyed()) systemBars(light); });
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        host = new FrameLayout(this);
        host.addView(web, new FrameLayout.LayoutParams(-1, -1));
        // Resize the WebView itself. WebView padding doesn't constrain the web document.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            host.setOnApplyWindowInsetsListener((v, insets) -> {
                int edges = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout();
                android.graphics.Insets bars = insets.getInsetsIgnoringVisibility(edges);
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            });
        } else {
            // Android 8–10 keep the platform's normal decor fitting and adjustResize.
            host.setFitsSystemWindows(true);
        }
        setContentView(host);
        host.requestApplyInsets();
        systemBars(systemLight());
        web.addJavascriptInterface(new Appearance(), "StudioAppearance");
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        // The document picker grants read access to the selected content URI only.
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                String name = uri.getLastPathSegment();
                if ((ORIGIN + "/" + name).equals(uri.toString()) && name != null) {
                    String type = null;
                    switch (name) {
                        case "index.html": type = "text/html"; break;
                        case "app.css": type = "text/css"; break;
                        case "app.js": type = "application/javascript"; break;
                        case "zxing_reader.wasm": type = "application/wasm"; break;
                        case "notices.txt": type = "text/plain"; break;
                    }
                    if (type != null) try {
                        return new WebResourceResponse(type, name.endsWith(".wasm") ? null : "utf-8",
                                getAssets().open(name));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Never draw the Android play-button placeholder on a live camera stream.
            @Override public android.graphics.Bitmap getDefaultVideoPoster() {
                return android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (selection != null) selection.onReceiveValue(null);
                selection = callback;
                boolean photo = false;
                for (String type : params.getAcceptTypes()) if (type.startsWith("image/")) photo = true;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(photo ? "image/*" : "*/*")
                    .putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                try { startActivityForResult(intent, PICK); }
                catch (android.content.ActivityNotFoundException e) { finishPick(null); }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                if (!ORIGIN.equals(request.getOrigin().toString().replaceFirst("/$", ""))
                        || resources.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])
                        || pending != null) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(resources);
                } else {
                    pending = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request == pending) pending = null;
            }
        });
        web.loadUrl(ORIGIN + "/index.html");
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] grants) {
        if (code == CAMERA && pending != null) {
            if (grants.length == 1 && grants[0] == PackageManager.PERMISSION_GRANTED)
                pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pending.deny();
            pending = null;
        }
    }

    private void finishPick(Uri uri) {
        if (selection != null)
            selection.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        selection = null;
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK) finishPick(result == RESULT_OK && data != null ? data.getData() : null);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.closeSheet && window.closeSheet()", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    @Override protected void onStop() {
        web.evaluateJavascript("window.releaseCamera && window.releaseCamera()", null);
        super.onStop();
    }
    @Override protected void onDestroy() {
        finishPick(null);
        if (pending != null) pending.deny();
        web.destroy();
        super.onDestroy();
    }
}
