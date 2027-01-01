package com.huka.voicechat;

import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Huka launcher: use the normal TWA launch flow without provider-triggered
 * QualityEnforcer process crashes. Navigation still opens in the browser;
 * this only opts out of the optional crash-on-quality-enforcement callback.
 */
public class HukaLauncherActivity extends LauncherActivity {
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback();
    }
}
