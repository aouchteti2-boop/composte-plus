package tn.composteplus.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody

private const val MAX_SIDE = 1600

/** Fichier temporaire dans lequel l'appareil photo enregistre l'image. */
fun newPhotoUri(context: Context): Uri {
    val dir = File(context.cacheDir, "photos").apply { mkdirs() }
    dir.listFiles()?.forEach { it.delete() }
    return FileProvider.getUriForFile(context, "${context.packageName}.photos", File(dir, "photo-${System.currentTimeMillis()}.jpg"))
}

/** Réduit la photo et la convertit en JPEG : envoi plus rapide, et position GPS retirée du fichier. */
suspend fun photoPart(context: Context, uri: Uri): MultipartBody.Part = withContext(Dispatchers.IO) {
    val bitmap = try {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
            val longest = maxOf(info.size.width, info.size.height)
            if (longest > MAX_SIDE) {
                val ratio = MAX_SIDE.toFloat() / longest
                decoder.setTargetSize((info.size.width * ratio).toInt().coerceAtLeast(1), (info.size.height * ratio).toInt().coerceAtLeast(1))
            }
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
    } catch (_: IOException) {
        throw ApiException("Cette photo est illisible. Choisissez-en une autre.")
    }
    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 82, out)
    MultipartBody.Part.createFormData("photo", "photo.jpg", RequestBody.create(MediaType.parse("image/jpeg"), out.toByteArray()))
}
