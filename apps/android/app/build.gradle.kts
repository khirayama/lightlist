import com.google.firebase.crashlytics.buildtools.gradle.CrashlyticsExtension

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
    alias(libs.plugins.firebase.crashlytics)
    id("com.google.android.gms.oss-licenses-plugin")
    alias(libs.plugins.baselineprofile)
}

val releaseKeystorePath = providers.environmentVariable("LIGHTLIST_ANDROID_KEYSTORE").orNull
val releaseKeystorePassword = providers.environmentVariable("LIGHTLIST_ANDROID_KEYSTORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("LIGHTLIST_ANDROID_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("LIGHTLIST_ANDROID_KEY_PASSWORD").orNull
val hasReleaseSigning =
    listOf(releaseKeystorePath, releaseKeystorePassword, releaseKeyAlias, releaseKeyPassword)
        .all { !it.isNullOrBlank() }
val allowDebugReleaseSigning =
    providers.gradleProperty("lightlistAllowDebugReleaseSigning").orNull == "true"
val requestedReleaseBuild =
    gradle.startParameter.taskNames
        .map { it.substringAfterLast(':') }
        .any {
            it == "build" ||
                it == "assemble" ||
                it == "bundle" ||
                it == "assembleRelease" ||
                it == "bundleRelease" ||
                it == "packageRelease"
        }

if (!hasReleaseSigning && !allowDebugReleaseSigning && requestedReleaseBuild) {
    throw GradleException(
        "Release 署名が未設定です。Play 提出用は `just bundle`、内部確認用 APK は `just build-release` を実行してください。",
    )
}

android {
    namespace = "com.lightlist.app"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        applicationId = "com.lightlist.app"
        minSdk = 24
        targetSdk = 37
        versionCode = providers.gradleProperty("LIGHTLIST_VERSION_CODE").get().toInt()
        versionName = providers.gradleProperty("LIGHTLIST_VERSION_NAME").get()
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            signingConfig = when {
                hasReleaseSigning -> signingConfigs.getByName("release")
                allowDebugReleaseSigning -> signingConfigs.getByName("debug")
                else -> signingConfigs.create("releaseRequiresSigning") {
                    storeFile = file("release-signing-not-configured.jks")
                    storePassword = "unavailable"
                    keyAlias = "unavailable"
                    keyPassword = "unavailable"
                }
            }
            isMinifyEnabled = true
            isShrinkResources = true
            configure<CrashlyticsExtension> {
                mappingFileUploadEnabled = hasReleaseSigning
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        buildConfig = true
        compose = true
    }
    lint {
        disable += "IconDuplicates"
        disable += "IconLauncherShape"
    }

    sourceSets.getByName("main").assets.directories.addAll(
        listOf(rootProject.file("../../shared/locales").path, rootProject.file("../../shared/licenses").path)
    )
}

dependencies {
    constraints {
        implementation(libs.guava)
    }
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.appcompat)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.profileinstaller)
    baselineProfile(project(":baselineprofile"))
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.analytics)
    implementation(libs.firebase.crashlytics)
    implementation(libs.firebase.messaging)
    implementation(libs.google.play.services.oss.licenses)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.zxing.core)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
