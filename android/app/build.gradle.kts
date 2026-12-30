plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// one version for everything: app/package.json
val version = Regex("\"version\": \"([0-9.]+)\"").find(rootProject.file("../app/package.json").readText())!!.groupValues[1]
val repo = providers.gradleProperty("repo").getOrElse("Abenezer-Fekadu/dimts")

// The web app (app/dist) is the interface; it is copied in without what only browsers need.
val web = tasks.register<Sync>("web") {
    val dist = rootProject.file("../app/dist")
    doFirst { check(dist.resolve("index.html").exists()) { "Build the web app first: cd app && npm run build" } }
    from(dist) { exclude("engine/**", "packs/*.dmt", "sw.js") }
    into(layout.buildDirectory.dir("web/www"))
}
// "full" carries the Amharic pack: install and use it with no internet at all. "lite" is 1 MB and downloads the pack.
val pack = tasks.register<Sync>("pack") {
    from(rootProject.file("../app/public/packs")) { include("am-*.dmt") }
    into(layout.buildDirectory.dir("pack/packs"))
}

android {
    namespace = "et.dimts.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "et.dimts.app"
        minSdk = 24
        targetSdk = 36
        versionCode = version.split(".").fold(0) { n, p -> n * 1000 + p.toInt() }
        versionName = version
        // where the app finds new languages and the release notes, and where its updates are
        buildConfigField("String", "PACK_HOST", "\"${providers.gradleProperty("packHost").getOrElse("https://raw.githubusercontent.com/$repo/main/app/public/")}\"")
        buildConfigField("String", "UPDATE_URL", "\"${providers.gradleProperty("updateUrl").getOrElse("https://github.com/$repo/releases/latest/download/dimts-android-lite.apk")}\"")
    }
    buildFeatures { buildConfig = true }
    flavorDimensions += "size"
    productFlavors {
        create("full") { dimension = "size" }
        create("lite") { dimension = "size" }
    }
    signingConfigs {
        // your own key: -PstoreFile=... -PstorePassword=... -PkeyAlias=... -PkeyPassword=...
        providers.gradleProperty("storeFile").orNull?.let { f ->
            create("release") {
                storeFile = file(f)
                storePassword = providers.gradleProperty("storePassword").get()
                keyAlias = providers.gradleProperty("keyAlias").get()
                keyPassword = providers.gradleProperty("keyPassword").get()
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard.pro")
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("web"))
    sourceSets["full"].assets.srcDir(layout.buildDirectory.dir("pack"))
    // smaller to download and to pass on by Bluetooth or Telegram
    packaging { jniLibs.useLegacyPackaging = true }
    // packs are compressed already
    androidResources { noCompress += "dmt" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") || it.name.contains("Lint") || it.name.contains("lint") }.configureEach { dependsOn(web, pack) }
