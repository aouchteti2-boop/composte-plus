package tn.composteplus.app.data

import com.google.gson.Gson
import com.google.gson.JsonParseException
import java.io.IOException
import java.util.concurrent.TimeUnit
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

/** Points d'accès de l'API Express utilisés par l'application Android. */
interface ComposteApi {
    @POST("auth/register") suspend fun register(@Body body: RegisterBody): AuthResponse
    @POST("auth/login") suspend fun login(@Body body: LoginBody): AuthResponse
    @POST("auth/logout") suspend fun logout(): Response<Unit>
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailBody): Message
    @POST("auth/reset-password") suspend fun resetPassword(@Body body: ResetBody): Message
    @POST("auth/change-password") suspend fun changePassword(@Body body: PasswordBody): Message
    @GET("auth/me") suspend fun me(): User
    @PATCH("auth/me") suspend fun updateProfile(@Body body: ProfileBody): User

    @GET("categories") suspend fun categories(): List<Category>

    @GET("declarations") suspend fun declarations(@Query("page") page: Int, @Query("available") available: Boolean? = null, @Query("size") size: Int = 20): Page<Declaration>
    @GET("declarations/{id}") suspend fun declaration(@Path("id") id: Int): Declaration
    @POST("declarations") suspend fun createDeclaration(@Body body: DeclarationBody): Declaration
    @PATCH("declarations/{id}") suspend fun updateDeclaration(@Path("id") id: Int, @Body body: DeclarationBody): Declaration
    @POST("declarations/{id}/cancel") suspend fun cancelDeclaration(@Path("id") id: Int): Declaration
    @Multipart @PUT("declarations/{id}/photo") suspend fun uploadPhoto(@Path("id") id: Int, @Part photo: MultipartBody.Part): Response<Unit>
    @GET("declarations/{id}/photo") suspend fun photo(@Path("id") id: Int): ResponseBody

    @GET("collections") suspend fun collections(@Query("page") page: Int, @Query("open") open: Boolean? = null, @Query("size") size: Int = 20): Page<CollectionRequest>
    @GET("collections/{id}") suspend fun collection(@Path("id") id: Int): CollectionRequest
    @POST("collections") suspend fun createCollection(@Body body: CollectionBody): CollectionRequest
    @POST("collections/{id}/cancel") suspend fun cancelCollection(@Path("id") id: Int, @Body body: ReasonBody = ReasonBody()): CollectionRequest

    @GET("stats/me") suspend fun contribution(): Contribution
    @POST("kompi") suspend fun kompi(): KompiState
    @POST("kompi/seen") suspend fun kompiSeen(): Response<Unit>
    @PUT("kompi/goal") suspend fun kompiGoal(@Body body: GoalBody): Response<Unit>
    @GET("ranking") suspend fun ranking(@Query("by") by: String, @Query("period") period: String): Ranking
    @GET("ranking/districts") suspend fun districts(): List<String>
    @GET("articles") suspend fun articles(): List<Article>
    @GET("articles/{id}") suspend fun article(@Path("id") id: Int): Article
    @GET("notifications") suspend fun notifications(@Query("page") page: Int, @Query("size") size: Int = 30): NotificationPage
    @POST("notifications/read") suspend fun markRead(@Body body: ReadBody): Response<Unit>

    @GET("distributions/available") suspend fun compostAvailable(): List<CompostStock>
    @GET("distributions/mine") suspend fun compostReceived(): List<ReceivedCompost>
}

/** Erreur présentable à l'utilisateur, avec les messages propres à chaque champ de formulaire. */
class ApiException(message: String, val status: Int = 0, val fields: Map<String, String> = emptyMap()) : Exception(message)

private class ErrorBody(val message: String?, val fields: Map<String, String>?)

fun <T> Response<T>.orThrow() { if (!isSuccessful) throw HttpException(this) }

/** Traduit toutes les erreurs techniques en messages clairs. */
suspend fun <T> apiCall(block: suspend () -> T): T = try {
    block()
} catch (e: HttpException) {
    val body = try { Gson().fromJson(e.response()?.errorBody()?.string(), ErrorBody::class.java) } catch (_: JsonParseException) { null }
    throw ApiException(body?.message ?: "Le serveur ne répond pas correctement. Réessayez dans un instant.", e.code(), body?.fields.orEmpty())
} catch (_: IOException) {
    throw ApiException("Connexion au serveur impossible. Vérifiez votre réseau puis réessayez.")
} catch (_: JsonParseException) {
    throw ApiException("Réponse du serveur illisible. Vérifiez que l'application est à jour.")
}

fun createApi(baseUrl: String, token: () -> String?, onExpired: () -> Unit): ComposteApi {
    val http = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS).readTimeout(90, TimeUnit.SECONDS) // L'hébergement gratuit met jusqu'à une minute à se réveiller.
        .addInterceptor { chain ->
            // Un 401 à la connexion signifie "mot de passe incorrect", pas "session expirée".
            val current = if (chain.request().url().encodedPath().endsWith("/auth/login")) null else token()
            val request = chain.request().newBuilder().header("X-Client", "mobile")
            if (current != null) request.header("Authorization", "Bearer $current")
            val response = chain.proceed(request.build())
            // Session expirée ou compte désactivé : retour à l'écran de connexion.
            if (response.code() == 401 && current != null) onExpired()
            response
        }.build()
    return Retrofit.Builder().baseUrl(baseUrl).client(http).addConverterFactory(GsonConverterFactory.create()).build().create(ComposteApi::class.java)
}
