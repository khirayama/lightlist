plugins {
    alias(libs.plugins.android.test)
    alias(libs.plugins.baselineprofile)
}

android {
    namespace = "com.lightlist.baselineprofile"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        minSdk = 28
        targetSdk = 37
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    targetProjectPath = ":app"

    // テスト専用の端末は Gradle が作って管理する（手元の AVD・実機のアプリやログインに触れない）
    testOptions.managedDevices.localDevices.create("testDevice") {
        device = "Pixel 6"
        apiLevel = 35
        systemImageSource = "aosp-atd"
    }
}

// 生成はアプリを入れ直してログインを消すため、対象端末は ANDROID_SERIAL で 1 台に絞る（Justfile の baseline-profile）
baselineProfile {
    useConnectedDevices = true
}

dependencies {
    implementation(libs.androidx.test.ext.junit)
    implementation(libs.androidx.uiautomator)
    implementation(libs.androidx.benchmark.macro.junit4)
}
