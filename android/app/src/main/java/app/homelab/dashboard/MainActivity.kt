// Dashboard — Android app (WebView) for the MY HOMELAB project
// v2026.12.08-2 : address screen: which page opens first (Classic, Aurora, Light buttons that fill in the page)
//                 and tips before typing the address ; v2026.12.08-1 : file picker for <input type="file"> (the "Import" button of the Supervision page did nothing
//                 in the app) ; v2026.12.07-1 : asks for the dashboard address on first launch (saved on the phone), so a ready-made
//                 APK works for everyone; "Change address" button on the error screen ; v2026.11 : first version
// Built by Playback71, with the help of Claude (Anthropic) — November 2026, updated December 2026

package app.homelab.dashboard

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.inputmethod.EditorInfo
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

class MainActivity : Activity() {

    companion object {
        // Optional: if you build the app yourself, you can put your address here
        // (e.g. "http://192.168.100.10:8085/"). Leave it empty to ask on first launch.
        private const val DEFAULT_URL = ""

        private const val PREFS = "dashboard"
        private const val KEY_URL = "url"
        private const val SETTINGS_LINK = "dashboard-app://settings"
        private const val PICK_FILE = 41
    }

    private var web: WebView? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private fun savedUrl(): String =
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_URL, null) ?: DEFAULT_URL

    private fun saveUrl(url: String) {
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_URL, url).apply()
    }

    // "192.168.100.10:8085" -> "http://192.168.100.10:8085/"
    private fun cleanUrl(input: String): String {
        var u = input.trim()
        if (u.isEmpty()) return ""
        if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://$u"
        if (!u.endsWith("/") && u.substringAfter("://").indexOf('/') < 0) u += "/"
        return u
    }

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun errorPage(url: String) = """
        <html><body style="background:#000;color:#fff;font-family:sans-serif;
        text-align:center;padding:48px 24px;font-size:20px">
        <h2 style="color:#FFD400">Dashboard unavailable</h2>
        <p>Check that the phone is on your home Wi-Fi (or your VPN).</p>
        <p style="color:#ccc;font-size:16px">Address: $url</p>
        <p><a href="$url" style="color:#fff;font-size:24px">Retry</a></p>
        <p><a href="$SETTINGS_LINK" style="color:#7fdfff;font-size:20px">Change address</a></p>
        </body></html>
    """.trimIndent()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val url = savedUrl()
        if (url.isEmpty()) showSetup("") else showDashboard(url, savedInstanceState)
    }

    // First launch (or "Change address"): ask for the dashboard address
    private fun showSetup(current: String) {
        web?.destroy()
        web = null

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(28), dp(48), dp(28), dp(28))
            setBackgroundColor(Color.BLACK)
        }
        fun text(s: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
            text = s
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            setTextColor(color)
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, dp(14))
        }

        box.addView(text("Dashboard address", 26f, Color.parseColor("#FFD400"), true))
        box.addView(text(
            "Type the address of your homelab dashboard, the same one you open in a browser.",
            18f, Color.WHITE))
        box.addView(text(
            "Why the app asks: every homelab has its own address, so it can't be built into the app. " +
            "It is saved on this phone only, and you can change it later (\"Change address\" on the error screen).",
            15f, Color.parseColor("#BBBBBB")))

        val field = EditText(this).apply {
            hint = "http://192.168.100.10:8085/"
            setText(current)
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_DONE
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#777777"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
        }
        box.addView(field)

        // Style buttons: keep the start of the address (http://IP:port/) and put the chosen page at the end
        fun withPage(page: String) {
            var t = field.text.toString().trim()
            if (t.isEmpty()) t = "http://"
            if (!t.contains("://")) t = "http://$t"
            val scheme = t.substringBefore("://")
            val host = t.substringAfter("://").substringBefore("/")
            field.setText("$scheme://$host/$page")
            field.setSelection(if (host.isEmpty()) "$scheme://".length else field.text.length)
        }
        val styles = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(6), 0, dp(6))
        }
        listOf("Classic" to "index.html", "Aurora" to "index-aurora.html", "Light" to "index-light.html").forEach { (label, page) ->
            styles.addView(Button(this).apply {
                text = label
                isAllCaps = false
                setOnClickListener { withPage(page) }
            }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
        box.addView(text("Start style (fills in the end of the address):", 15f, Color.parseColor("#DDDDDD")).apply {
            setPadding(0, dp(12), 0, 0)
        })
        box.addView(styles)

        val error = text("", 15f, Color.parseColor("#FF6B6B"))
        val save = Button(this).apply { text = "Save and open" }

        val go = {
            val u = cleanUrl(field.text.toString())
            if (u.isEmpty() || u.substringAfter("://").length < 3) {
                error.text = "Please type an address, for example http://192.168.100.10:8085/"
            } else {
                saveUrl(u)
                showDashboard(u, null)
            }
        }
        save.setOnClickListener { go() }
        field.setOnEditorActionListener { _, id, _ ->
            if (id == EditorInfo.IME_ACTION_DONE) { go(); true } else false
        }

        box.addView(save)
        box.addView(error)
        box.addView(text("Which page opens first", 18f, Color.parseColor("#FFD400"), true).apply {
            setPadding(0, dp(18), 0, dp(8))
        })
        box.addView(text(
            "The end of the address chooses the page and the style:\n" +
            "•  …/index.html : Classic style\n" +
            "•  …/index-aurora.html : Aurora style (dark glass)\n" +
            "•  …/index-light.html : Light style\n" +
            "•  any other page works too, for example …/menaces.html (threat map) or …/supervision-aurora.html\n" +
            "•  only the IP and port (…:8085/) opens the Classic home page",
            15f, Color.parseColor("#DDDDDD")))
        box.addView(text("Before you type", 18f, Color.parseColor("#FFD400"), true).apply {
            setPadding(0, dp(10), 0, dp(8))
        })
        box.addView(text(
            "•  Open the address in the phone's browser first: if it works there, it works here.\n" +
            "•  Check every number: 192.168… is not 192.169… (a wrong number gives a black screen for a while, then the error screen).\n" +
            "•  Keep http:// (most homelab dashboards have no https) and the port, for example :8085.\n" +
            "•  Away from home, turn your VPN on first (for example WireGuard).\n" +
            "•  Settings of a page (for example the Home Assistant address and token on Supervision) are kept per device: " +
            "enter them again, or use Import, after a new install.",
            15f, Color.parseColor("#DDDDDD")))
        box.addView(text(
            "Examples: http://192.168.100.10:8085/index-aurora.html (local IP and port of your dashboard), " +
            "or https://dashboard.example.com/ if you use your own domain.",
            15f, Color.parseColor("#DDDDDD")))

        setContentView(ScrollView(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(box)
        })
        field.requestFocus()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun showDashboard(url: String, savedInstanceState: Bundle?) {
        val w = WebView(this)
        web = w
        w.setBackgroundColor(Color.BLACK)
        setContentView(w)

        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true   // needed for localStorage (the Supervision page settings)
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.toString() == SETTINGS_LINK) {
                    showSetup(savedUrl())
                    return true
                }
                return false
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) {
                    view.loadDataWithBaseURL(null, errorPage(url), "text/html", "utf-8", null)
                }
            }
        }

        // A WebView ignores <input type="file"> unless the app opens the file picker itself
        // (used by the "Import" button of the Supervision page).
        w.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val pick = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"   // ".json" is not a type Android knows; the page checks the file itself
                }
                return try {
                    startActivityForResult(Intent.createChooser(pick, "Choose a file"), PICK_FILE)
                    true
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }

        if (savedInstanceState == null) w.loadUrl(url) else w.restoreState(savedInstanceState)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == PICK_FILE) {
            fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCallback = null
        } else {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web?.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val w = web
        if (w != null && w.canGoBack()) w.goBack() else super.onBackPressed()
    }
}
