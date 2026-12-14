package com.zona1972.huyamba;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.graphics.Color;
import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends Activity {
    private WebView webView;
    private ProgressBar progress;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private static final String HOME = "https://ru.huyamba.name/";
    private static final Set<String> AD_HOSTS = new HashSet<>(Arrays.asList(
            "doubleclick.net", "googlesyndication.com", "googleadservices.com",
            "adservice.google.com", "adnxs.com", "popads.net", "popcash.net",
            "exoclick.com", "trafficjunky.net", "juicyads.com", "clickadu.com",
            "propellerads.com", "adsterra.com"
    ));

    private boolean isAdHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase();
        for (String domain : AD_HOSTS) {
            if (h.equals(domain) || h.endsWith("." + domain)) return true;
        }
        return false;
    }

    private WebResourceResponse emptyResponse() {
        return new WebResourceResponse("text/plain", "UTF-8",
                new ByteArrayInputStream(new byte[0]));
    }

    private void injectAdHidingScript(WebView view) {
        String js = "(function(){"
          + "if(window.__huyambaAdFilterInstalled)return;window.__huyambaAdFilterInstalled=true;"
          + "var scan=function(){try{"
          + "var els=document.querySelectorAll('body *');"
          + "for(var i=0;i<els.length;i++){var e=els[i];if(!e||e.dataset.huyambaAdChecked==='1')continue;"
          + "var s=getComputedStyle(e);if(s.position!=='fixed'&&s.position!=='sticky')continue;"
          + "var r=e.getBoundingClientRect(),w=innerWidth,h=innerHeight;"
          + "if(r.width<w*0.62||r.height<65||r.height>Math.min(340,h*0.55)||r.bottom<h-5||r.bottom>h+100)continue;"
          + "if(e.querySelector('video')||e.tagName==='VIDEO')continue;"
          + "var txt=((e.innerText||'')+' '+(e.getAttribute('class')||'')+' '+(e.id||'')).toLowerCase();"
          + "var hasMedia=!!e.querySelector('iframe,img,a');"
          + "var hasClose=!!e.querySelector('[aria-label*=close i],[title*=close i],button,[class*=close i],[class*=close i]');"
          + "var adWords=/advert|реклам|online|photo|фото|знаком|click|promo|banner|adsby|ad-container/.test(txt);"
          + "if(!hasMedia&&!hasClose&&!adWords)continue;"
          + "var target=e;for(var p=0;p<3&&target.parentElement;p++){var ps=getComputedStyle(target.parentElement);"
          + "if(ps.position==='fixed'||ps.position==='absolute')target=target.parentElement;else break;}"
          + "target.style.setProperty('display','none','important');target.dataset.huyambaAdChecked='1';"
          + "}}catch(x){}};"
          + "scan();new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true,attributes:true});"
          + "})();";
        view.evaluateJavascript(js, null);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        webView = new WebView(this);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setIndeterminate(false);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.RED));

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, 6);
        root.addView(progress, pp);
        setContentView(root);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.requestFocus(View.FOCUS_DOWN);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (isAdHost(request.getUrl().getHost())) return emptyResponse();
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectAdHidingScript(view);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String host = request.getUrl().getHost();
                return host == null || !(host.equals("ru.huyamba.name")
                        || host.endsWith(".huyamba.name")
                        || host.equals("mamba.huyamba.icu")
                        || host.endsWith(".huyamba.icu"));
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture, android.os.Message resultMsg) {
                return false;
            }

            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                ((FrameLayout) findViewById(android.R.id.content)).addView(customView,
                        new FrameLayout.LayoutParams(-1, -1));
                webView.setVisibility(View.GONE);
                progress.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                ((FrameLayout) findViewById(android.R.id.content)).removeView(customView);
                customView = null;
                webView.setVisibility(View.VISIBLE);
                if (customViewCallback != null) customViewCallback.onCustomViewHidden();
                customViewCallback = null;
            }
        });

        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl(HOME);
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            onHideFullscreen();
        } else if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void onHideFullscreen() {
        if (customView != null) {
            ((FrameLayout) findViewById(android.R.id.content)).removeView(customView);
            customView = null;
            webView.setVisibility(View.VISIBLE);
            if (customViewCallback != null) customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && customView != null) {
            onHideFullscreen();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}