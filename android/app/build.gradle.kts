plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.homelab.dashboard"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.homelab.dashboard"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "1.2"
    }

    // Always the same signing key (dashboard-debug.keystore, a debug key with the standard "android"
    // passwords), so a new version installs over the old one without uninstalling it first.
    // It is a public debug key: install the app only from this repository's release page.
    signingConfigs {
        getByName("debug") {
            storeFile = file("dashboard-debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
