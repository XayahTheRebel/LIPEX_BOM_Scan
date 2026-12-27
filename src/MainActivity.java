package studio.lipex.bomscan;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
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

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff0e161e);
        if (Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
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
    @Override protected void onDestroy() {
        finishPick(null);
        if (pending != null) pending.deny();
        web.destroy();
        super.onDestroy();
    }
}
