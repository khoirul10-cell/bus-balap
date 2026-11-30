plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val syncedWebUrl = (project.findProperty("BUSCAM_WEB_URL") as String?)
    ?: "https://ais-pre-imjsam6kxjxld7gfc3xnhg-878863668099.asia-east1.run.app/"
val syncedVersionName = (project.findProperty("BUSCAM_VERSION_NAME") as String?) ?: "1.0.0"
val syncedVersionCode = ((project.findProperty("BUSCAM_VERSION_CODE") as String?) ?: "1").toInt()

android {
    namespace = "id.buscam.rover"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.buscam.rover"
        minSdk = 24
        targetSdk = 35
        versionCode = syncedVersionCode
        versionName = syncedVersionName

        buildConfigField("String", "WEB_APP_URL", "\"$syncedWebUrl\"")
        buildConfigField("String", "DEFAULT_ESP32_IP", "\"192.168.203.206\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Uses debug signing fallback only if no release keystore env is provided
            signingConfig = signingConfigs.getByName("debug")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
