package com.yjstudio.yujutown;

import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private static final Uri POLICY = Uri.parse("https://kimjungho23-beep.github.io/yuju-nori/privacy.html");
    private long exitUntil;
    private Toast exitHint;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                long now = SystemClock.elapsedRealtime();
                if (now < exitUntil) {
                    finish();
                    return;
                }
                exitUntil = now + 2000;
                if (exitHint != null) exitHint.cancel();
                exitHint = Toast.makeText(MainActivity.this, R.string.back_again, Toast.LENGTH_SHORT);
                exitHint.show();
            }
        });

        if (bridge == null) return;
        // 큰 화면이나 분할 창에서는 시스템이 sensorLandscape를 무시할 수 있습니다.
        // 세로로 남은 창에서는 놀이판 전체를 가운데에 두고 터치 좌표도 그대로 맞춥니다.
        FrameLayout content = findViewById(android.R.id.content);
        View game = content.getChildAt(0);
        // WebView 안에서는 이미 가로이므로 바깥 창의 여백에 회전 안내를 둡니다.
        TextView turn = new TextView(this);
        turn.setText(R.string.turn_landscape);
        turn.setTextColor(0xff154f7a);
        turn.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        turn.setGravity(Gravity.CENTER);
        turn.setMaxLines(2);
        turn.setCompoundDrawablesRelativeWithIntrinsicBounds(R.drawable.turn_device, 0, 0, 0);
        float dp = getResources().getDisplayMetrics().density;
        turn.setCompoundDrawablePadding(Math.round(12 * dp));
        turn.setBackgroundResource(R.drawable.turn_panel);
        turn.setVisibility(View.GONE);
        content.addView(turn, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        content.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> {
            int width = r - l, height = b - t;
            if (width <= 0 || height <= 0 || (width == oldR - oldL && height == oldB - oldT)) return;
            boolean portrait = width <= height;
            int target = portrait ? width * 5 / 8 : ViewGroup.LayoutParams.MATCH_PARENT;
            turn.setVisibility(portrait ? View.VISIBLE : View.GONE);
            if (portrait) {
                turn.setMaxWidth((int) (width * .94f));
                turn.setTextSize(Math.min(24f, Math.max(14f, width / dp / 22f)));
                // 상단 여백의 중심에 배치합니다. 기기를 돌려도 게임을 다시 열지 않아요.
                turn.setMaxHeight((height - target) / 2);
                turn.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.AT_MOST),
                        View.MeasureSpec.makeMeasureSpec((height - target) / 2, View.MeasureSpec.AT_MOST));
                turn.setTranslationY(((height - target) / 2f - turn.getMeasuredHeight()) / 2f);
            }
            FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) game.getLayoutParams();
            if (params.height != target) {
                params.height = target;
                params.gravity = Gravity.CENTER;
                game.setLayoutParams(params);
            }
        });
        bridge.getWebView().getSettings().setGeolocationEnabled(false);
        bridge.getWebView().getSettings().setAllowFileAccess(false);
        bridge.getWebView().getSettings().setAllowContentAccess(false);
        // 앱 안에서는 내장 화면만 탐색합니다. 부모 확인 뒤 여는 방침만 브라우저로 넘깁니다.
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && "localhost".equals(url.getAuthority())) {
                    return super.shouldOverrideUrlLoading(view, request);
                }
                if (request.isForMainFrame() && POLICY.equals(url)) {
                    return super.shouldOverrideUrlLoading(view, request);
                }
                return true;
            }
        });
    }

    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    // 웹의 visibilitychange가 재생 상태를 정리하기 전에 오는 일시정지도 처리합니다.
    private void pauseWebView(boolean paused) {
        if (bridge == null) return;
        WebView view = bridge.getWebView();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO)) {
            WebViewCompat.setAudioMuted(view, paused);
        }
        if (paused) view.onPause();
        else view.onResume();
    }

    @Override
    public void onPause() {
        exitUntil = 0;
        if (exitHint != null) exitHint.cancel();
        pauseWebView(true);
        super.onPause();
    }

    @Override
    public void onResume() {
        super.onResume();
        hideBars();
        pauseWebView(false);
    }
}
