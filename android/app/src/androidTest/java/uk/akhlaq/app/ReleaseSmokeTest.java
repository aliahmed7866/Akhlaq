package uk.akhlaq.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.view.*;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.*;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
import static androidx.test.espresso.Espresso.onView;
import static androidx.test.espresso.matcher.ViewMatchers.withText;
import static androidx.test.espresso.action.ViewActions.click;

/** Real bundled WebView + Android bridge, with the emulator network disabled by CI. */
@RunWith(AndroidJUnit4.class)
public class ReleaseSmokeTest {
    private ActivityScenario<MainActivity> activity;
    private WebView find(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) for (int i=0; i<((ViewGroup)view).getChildCount(); i++) {
            WebView found=find(((ViewGroup)view).getChildAt(i)); if (found!=null) return found;
        }
        return null;
    }
    private String js(String expression) throws Exception {
        CountDownLatch done=new CountDownLatch(1); AtomicReference<String> result=new AtomicReference<>();
        activity.onActivity(a -> { WebView web=find(a.getWindow().getDecorView());
            if (web==null) { done.countDown(); return; }
            web.evaluateJavascript(expression, value -> { result.set(value); done.countDown(); });
        });
        assertTrue("WebView response timed out: "+expression,done.await(25,TimeUnit.SECONDS)); return result.get();
    }
    private void until(String expression) throws Exception {
        long end=SystemClock.elapsedRealtime()+45000;
        do { if ("true".equals(js("Boolean("+expression+")"))) return; SystemClock.sleep(100); }
        while (SystemClock.elapsedRealtime()<end);
        fail("Not ready: "+expression+"; last result="+js(expression));
    }
    private void route(String hash) throws Exception { js("location.hash='"+hash+"'"); until("location.hash==='#"+hash+"'"); }
    @Before public void launch() throws Exception {
        activity=ActivityScenario.launch(MainActivity.class);
        until("document.querySelectorAll('#prayers li').length===6");
        // A fragment-only location.replace does not reload the document. Recreate
        // the activity so every test gets fresh JS state after clearing Web storage.
        js("localStorage.clear();window.__previousTestDocument=true");
        activity.recreate();
        until("document.querySelectorAll('#prayers li').length===6 && !window.__previousTestDocument");
        route("home");
    }
    @After public void close() { if (activity!=null) activity.close(); }
    @Test public void offlineReaderHadithAndPrivacy() throws Exception {
        route("quran/1:1"); until("document.querySelectorAll('.ayah').length===7");
        js("document.querySelector('[data-reader-preset=arabic-urdu]').click()");
        until("document.querySelector('.ayah-urdu')?.textContent.length>10");
        assertEquals("true",js("document.querySelector('#quran-audio').paused"));
        route("learn/hadith/5351"); until("document.querySelector('#hadith-list article .hadith-body')?.textContent.length>50");
        js("document.querySelector('#hadith-language').value='ur';document.querySelector('#hadith-language').dispatchEvent(new Event('change'))");
        until("document.querySelector('#hadith-list .hadith-translation[lang=ur]')?.textContent.length>20");
        js("location.href='/privacy.html'"); until("document.querySelector('h1')?.textContent==='Akhlaq privacy policy'");
        assertEquals("true",js("document.body.textContent.includes('Retention and deletion')"));
    }
    @Test public void savedVersesSurviveActivityRecreation() throws Exception {
        route("quran/1:1"); until("document.querySelectorAll('.ayah').length===7");
        js("document.querySelector('[data-bookmark=\"1\"]').click()");
        activity.recreate(); until("document.querySelectorAll('#prayers li').length===6");
        route("quran/1:1"); until("document.querySelectorAll('.ayah').length===7");
        js("document.querySelector('#reader-saved-open').click()");
        until("document.querySelectorAll('#quran-saved-list li').length===1");
    }
    @Test public void cancellationDoesNotClaimTheBackupWasSaved() throws Exception {
        route("settings"); js("document.querySelector('#export-backup').closest('details').open=true;document.querySelector('#export-backup').click()");
        // The native Documents UI owns focus, so do not evaluate JS until it has closed.
        SystemClock.sleep(1500);
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        until("document.querySelector('#backup-status').textContent.includes('Save cancelled')");
    }
    @Test public void backClosesExploreBeforeLeavingToday() throws Exception {
        js("document.querySelector('#open-explore').focus();document.querySelector('#open-explore').click()");
        until("document.querySelector('#explore-dialog').open");
        androidx.test.espresso.Espresso.closeSoftKeyboard();
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        until("!document.querySelector('#explore-dialog').open");
        assertEquals("\"#home\"", js("location.hash"));
        assertEquals("true", js("document.activeElement.id === 'open-explore'"));
    }
    @Test public void largeTextReflowsAcrossMainScreens() throws Exception {
        js("document.documentElement.style.fontSize='32px'");
        for (String hash:new String[]{"home","quran/1:1","qibla","practice","dhikr","settings","learn/hadith/5351","essentials/kalimat"}) {
            route(hash); SystemClock.sleep(300);
            assertEquals(hash,"true",js("document.documentElement.scrollWidth<=innerWidth+1"));
        }
    }
    @Test public void rendererRecoveryPreservesRecords() throws Exception {
        js("localStorage.setItem('akhlaq-recovery-test','retained')");
        activity.onActivity(a -> {
            WebView web=find(a.getWindow().getDecorView());
            assertNotNull(web.getWebViewRenderProcess()); assertTrue(web.getWebViewRenderProcess().terminate());
        });
        SystemClock.sleep(1500);
        onView(withText("Reopen")).perform(click());
        until("document.querySelectorAll('#prayers li').length===6");
        assertEquals("\"retained\"",js("localStorage.getItem('akhlaq-recovery-test')"));
    }
    @Test public void topicsReferencesAndSavedHadiths() throws Exception {
        route("learn/hadith"); until("document.querySelectorAll('#topic-cards button').length===23");
        js("document.querySelector('#browse-topics').click(); document.querySelector('#topic-cards button').click()");
        until("document.querySelector('#hadith-topic').value==='Character & speech'");
        js("document.querySelector('#learn-reset').click(); const qEl=document.querySelector('#learn-query'); qEl.value='Bukhari ۱'; qEl.dispatchEvent(new Event('input'))");
        until("document.querySelectorAll('[data-open-hadith]').length===1 && document.querySelector('#hadith-4560')");
        js("document.querySelector('#hadith-4560 [data-save-hadith]').click()");
        until("document.querySelector('#hadith-4560 button').getAttribute('aria-pressed')==='true'");
        activity.recreate(); until("document.querySelectorAll('#prayers li').length===6");
        route("learn/hadith"); until("document.querySelector('#hadith-saved-shortcut').textContent.includes('1')");
        js("document.querySelector('#hadith-saved-shortcut').click()");
        until("document.querySelector('#hadith-4560') && document.querySelectorAll('[data-open-hadith]').length===1");
        route("learn/hadith/10883");
        until("document.querySelector('#hadith-10883 .edition-note')?.textContent.includes('750')");
    }
    private void waitForAudioPrompt() throws Exception {
        // The bridge returns before Android attaches the AlertDialog. Wait for the
        // actual prompt and require the dialog window rather than the activity.
        long end = SystemClock.elapsedRealtime() + 15000;
        var automation = InstrumentationRegistry.getInstrumentation().getUiAutomation();
        do {
            var root = automation.getRootInActiveWindow();
            if (root != null && !root.findAccessibilityNodeInfosByText("Allow online Quran audio?").isEmpty()) return;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < end);
        fail("Audio consent dialog was not shown");
    }
    @Test public void decliningAudioLeavesReadingAvailable() throws Exception {
        activity.onActivity(a -> a.getSharedPreferences("audio-access", 0).edit().clear().apply());
        route("quran/1:1"); until("document.querySelectorAll('.ayah').length===7");
        tap("#quran-play");
        waitForAudioPrompt();
        onView(withText("Cancel")).inRoot(androidx.test.espresso.matcher.RootMatchers.isDialog()).perform(click());
        // A WebView need not own keyboard focus after dismissing a system dialog.
        // Prove the reader accepts actual touch input and continues working.
        tap(".ayah [data-bookmark]");
        until("document.querySelector('.ayah [data-bookmark]').getAttribute('aria-pressed')==='true'");
        activity.onActivity(a -> assertFalse(a.getSharedPreferences("audio-access", 0).getBoolean("allowed", false)));
        assertEquals("false", js("!!JSON.parse(AkhlaqNative.status()).playing"));
        assertEquals("7", js("document.querySelectorAll('.ayah').length"));
        assertEquals("false",js("Array.from(document.querySelector('#download-mode').options).some(o=>o.value.includes('urdu'))"));
    }

    private void tap(String selector) throws Exception {
        String expr="document.querySelector('"+selector+"')";
        until(expr+"?.getBoundingClientRect().width>0");
        js(expr+".scrollIntoView({block:'center',behavior:'instant'})");
        SystemClock.sleep(1000);
        String point=js("(()=>{const r="+expr+".getBoundingClientRect();return [(r.left+r.width/2)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio]})()");
        org.json.JSONArray coords=new org.json.JSONArray(point);
        int[] offset=new int[2];
        activity.onActivity(a -> find(a.getWindow().getDecorView()).getLocationOnScreen(offset));
        float x=(float)coords.getDouble(0)+offset[0], y=(float)coords.getDouble(1)+offset[1];
        long down=SystemClock.uptimeMillis();
        for (int type : new int[]{MotionEvent.ACTION_DOWN,MotionEvent.ACTION_UP}) {
            MotionEvent e=MotionEvent.obtain(down,SystemClock.uptimeMillis(),type,x,y,0);
            e.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            InstrumentationRegistry.getInstrumentation().sendPointerSync(e);
            e.recycle(); SystemClock.sleep(130);
        }
        SystemClock.sleep(650);
    }
    // Run separately on a new, network-enabled emulator for Play's service demonstration.
    @Test public void onlineAudioDemo() throws Exception {
        Assume.assumeTrue("Explicit online run only", "true".equals(InstrumentationRegistry.getArguments().getString("online")));
        var instrumentation=InstrumentationRegistry.getInstrumentation();
        File root=instrumentation.getTargetContext().getFilesDir();
        assertTrue(new File(root,"capture-ready").createNewFile());
        long expires=SystemClock.elapsedRealtime()+30000;
        while (!new File(root,"recording").exists() && SystemClock.elapsedRealtime()<expires) SystemClock.sleep(100);
        assertTrue("Recorder did not start", new File(root,"recording").exists());
        SystemClock.sleep(1500);
        tap(".tab-bar a[data-route=quran]");
        until("document.querySelectorAll('.ayah').length===7");
        tap("[data-reader-preset=arabic]");
        tap("#quran-play");
        SystemClock.sleep(2200);
        waitForAudioPrompt();
        onView(withText("Allow audio")).inRoot(androidx.test.espresso.matcher.RootMatchers.isDialog()).perform(click());
        until("JSON.parse(AkhlaqNative.status()).seconds>0.15");
        SystemClock.sleep(1800);
        instrumentation.getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS);
        SystemClock.sleep(3500);
        instrumentation.getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK);
        SystemClock.sleep(1300);
        tap("#player-toggle");
        until("!JSON.parse(AkhlaqNative.status()).playing");
        tap("#player-close");
        tap("#reader-tools > summary");
        tap("#native-downloads > summary");
        tap("#native-download");
        SystemClock.sleep(600);
        instrumentation.getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS);
        SystemClock.sleep(2000);
        instrumentation.getUiAutomation().performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK);
        until("JSON.parse(AkhlaqNative.status()).downloads.completed>=7");
        SystemClock.sleep(2500);
    }
    @Test public void captureActualAndroidScreens() throws Exception {
        // These are emulator captures of real app content, with no fake bridge or sensor samples.
        route("home"); capture("01-today");
        route("quran/1:1"); until("document.querySelectorAll('.ayah').length===7");
        js("document.querySelector('[data-reader-preset=arabic-urdu]').click()");
        until("document.querySelector('.ayah-urdu')?.textContent.length>10");
        js("document.querySelector('#reader-focus').click()"); capture("02-quran-urdu");
        route("learn/hadith/5351"); until("document.querySelector('#hadith-list article .hadith-body')?.textContent.length>50"); capture("03-hadith");
        route("essentials/duas"); until("document.querySelector('#companion-content')?.textContent.length>50"); capture("04-duas");
        route("learn/hadith"); until("document.querySelectorAll('#topic-cards button').length===23");
        js("document.querySelector('#browse-topics').click()"); capture("05-topics");
        route("practice"); until("!document.querySelector('#practice').hidden"); capture("06-practice");
        route("dhikr"); until("!document.querySelector('#dhikr').hidden"); capture("07-dhikr");
    }
    private void capture(String name) throws Exception {
        String anchor=switch(name) {
            case "02-quran-urdu" -> ".chapter-heading";
            case "03-hadith" -> ".hadith-reader-card";
            case "05-topics" -> ".library-tools";
            case "07-dhikr" -> "#dhikr";
            default -> "";
        };
        if (anchor.isEmpty()) js("window.scrollTo(0,0)");
        else js("document.querySelector('"+anchor+"').scrollIntoView({behavior:'instant',block:'start'})");
        CountDownLatch frame=new CountDownLatch(1);
        activity.onActivity(a -> find(a.getWindow().getDecorView()).postVisualStateCallback(1, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) { frame.countDown(); }
        }));
        assertTrue("Frame ready for "+name, frame.await(20,TimeUnit.SECONDS));
        InstrumentationRegistry.getInstrumentation().waitForIdleSync();
        SystemClock.sleep(2100);
        Bitmap bitmap=InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot();
        assertNotNull(bitmap); File folder=new File(InstrumentationRegistry.getInstrumentation().getTargetContext().getFilesDir(),"store-captures");
        assertTrue(folder.isDirectory() || folder.mkdirs());
        try (OutputStream out=new FileOutputStream(new File(folder,name+".png"))) { assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG,100,out)); }
        bitmap.recycle();
    }
}
