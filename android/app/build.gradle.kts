plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "tn.composteplus.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "tn.composteplus.app"
        minSdk = 28
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0"
        buildConfigField("String", "API_URL", "\"${providers.gradleProperty("API_URL").get()}\"")
    }
    buildTypes {
        // Installable à côté de la version publiée, et autorisée à joindre un serveur local en HTTP.
        debug { applicationIdSuffix = ".debug" }
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // Dictionnaire arabe partagé avec le site.
    sourceSets { getByName("main") { assets.srcDir("../../web/public/i18n") } }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.core.ktx)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.coroutines.android)
    implementation(libs.retrofit)
    implementation(libs.retrofit.gson)
    implementation(libs.work.runtime)
    implementation(libs.zxing.core)
    testImplementation(libs.junit)
}
