package tn.composteplus.app.data

import com.google.gson.annotations.SerializedName

// Modèles échangés avec l'API. Les dates restent au format AAAA-MM-JJ ou ISO 8601.

data class User(
    val id: Int,
    @SerializedName("full_name") val fullName: String,
    val email: String,
    val phone: String,
    val address: String,
    val district: String?,
    @SerializedName("role_code") val role: String,
    @SerializedName("role_label") val roleLabel: String,
    @SerializedName("user_type") val userType: String,
    @SerializedName("organization_name") val organization: String?,
)

data class AuthResponse(val token: String, val user: User)
data class Message(val message: String)
data class Page<T>(val items: List<T>, val total: Int, val page: Int, val size: Int)

data class Category(val id: Int, val label: String, val description: String, val guidance: String)

data class Declaration(
    val id: Int,
    @SerializedName("category_id") val categoryId: Int,
    @SerializedName("category_label") val category: String,
    @SerializedName("estimated_kg") val estimatedKg: Double,
    @SerializedName("collected_kg") val collectedKg: Double?,
    val description: String,
    val address: String,
    @SerializedName("preferred_date") val preferredDate: String,
    @SerializedName("extra_info") val extraInfo: String,
    val status: String,
    @SerializedName("rejection_reason") val rejectionReason: String?,
    @SerializedName("has_photo") val hasPhoto: Boolean,
    @SerializedName("request_id") val requestId: Int?,
    @SerializedName("created_at") val createdAt: String,
) {
    val editable get() = status == "SOUMISE" || status == "VALIDEE"
}

data class CollectionRequest(
    val id: Int,
    val address: String,
    @SerializedName("preferred_date") val preferredDate: String,
    val notes: String,
    val status: String,
    @SerializedName("closing_reason") val closingReason: String?,
    @SerializedName("created_at") val createdAt: String,
    @SerializedName("collector_name") val collector: String?,
    @SerializedName("centre_name") val centre: String?,
    @SerializedName("scheduled_on") val scheduledOn: String?,
    @SerializedName("collected_on") val collectedOn: String?,
    @SerializedName("declarations_count") val declarationsCount: Int,
    @SerializedName("estimated_kg") val estimatedKg: Double,
    @SerializedName("collected_kg") val collectedKg: Double?,
    // Présents uniquement dans le détail d'une demande.
    val items: List<CollectionItem>?,
    val history: List<StatusEntry>?,
    val latitude: Double?,
    val longitude: Double?,
) {
    val cancellable get() = status in listOf("EN_ATTENTE", "ACCEPTEE", "PLANIFIEE")
}

data class CollectionItem(
    val id: Int,
    @SerializedName("category_label") val category: String,
    @SerializedName("estimated_kg") val estimatedKg: Double,
    @SerializedName("collected_kg") val collectedKg: Double?,
)

data class StatusEntry(val id: Int, val status: String, val comment: String, @SerializedName("created_at") val createdAt: String)

data class Contribution(
    @SerializedName("declared_kg") val declaredKg: Double,
    @SerializedName("collected_kg") val collectedKg: Double,
    @SerializedName("processed_kg") val processedKg: Double,
    val declarations: Int,
    val requests: Int,
    val completed: Int,
    @SerializedName("requests_by_status") val byStatus: List<StatusCount>,
    val history: List<ContributionEntry>,
)

data class StatusCount(val status: String, val n: Int)
data class ContributionEntry(
    @SerializedName("request_id") val requestId: Int,
    @SerializedName("collected_on") val collectedOn: String,
    @SerializedName("centre_name") val centre: String,
    @SerializedName("declared_kg") val declaredKg: Double,
    @SerializedName("collected_kg") val collectedKg: Double,
    @SerializedName("processed_kg") val processedKg: Double,
)

data class Article(val id: Int, val title: String, val section: String, val summary: String, val content: String?)

data class AppNotification(
    val id: Int,
    val title: String,
    val message: String,
    @SerializedName("entity_type") val entityType: String?,
    @SerializedName("entity_id") val entityId: Int?,
    @SerializedName("read_at") val readAt: String?,
    @SerializedName("created_at") val createdAt: String,
)
data class NotificationPage(val items: List<AppNotification>, val total: Int, val unread: Int)

data class CompostStock(
    @SerializedName("centre_id") val centreId: Int,
    @SerializedName("centre_name") val centre: String,
    val address: String,
    val phone: String?,
    @SerializedName("remaining_kg") val remainingKg: Double,
)
data class ReceivedCompost(
    val id: Int,
    val reference: String,
    @SerializedName("centre_name") val centre: String,
    @SerializedName("quantity_kg") val quantityKg: Double,
    @SerializedName("distributed_on") val distributedOn: String,
)

data class KompiStep(val key: String, val done: Boolean)
/** État de la mascotte. stage : 1 endormi, 2 éveillé, 3 en germe, 4 en fleur. */
data class KompiState(
    val stage: Int,
    val declarations: Int,
    @SerializedName("collected_kg") val collectedKg: Double,
    @SerializedName("month_kg") val monthKg: Double,
    @SerializedName("goal_kg") val goalKg: Double,
    val streak: Int,
    val steps: List<KompiStep>,
    val onboarded: Boolean,
    val badges: List<String>,
    @SerializedName("new_badges") val newBadges: List<String>,
)
data class GoalBody(@SerializedName("monthly_kg") val monthlyKg: Double)

data class Rank(val rank: Int, val name: String, val kg: Double, val people: Int, val mine: Boolean)
data class Ranking(val items: List<Rank>, @SerializedName("has_place") val hasPlace: Boolean)

// ---------- Corps des requêtes ----------
data class LoginBody(val email: String, val password: String)
data class RegisterBody(
    @SerializedName("full_name") val fullName: String,
    val email: String,
    val phone: String,
    val password: String,
    @SerializedName("user_type") val userType: String,
    val address: String,
    val district: String?,
    @SerializedName("organization_name") val organization: String?,
)
data class EmailBody(val email: String)
data class ResetBody(val email: String, val code: String, val password: String)
data class ProfileBody(@SerializedName("full_name") val fullName: String, val phone: String, val address: String, val district: String?)
data class PasswordBody(@SerializedName("current_password") val current: String, val password: String)
data class DeclarationBody(
    @SerializedName("category_id") val categoryId: Int,
    @SerializedName("estimated_kg") val estimatedKg: Double,
    val description: String,
    val address: String,
    @SerializedName("preferred_date") val preferredDate: String,
    @SerializedName("extra_info") val extraInfo: String,
)
data class CollectionBody(
    @SerializedName("declaration_ids") val declarationIds: List<Int>,
    val address: String,
    @SerializedName("preferred_date") val preferredDate: String,
    val notes: String,
    val latitude: Double?,
    val longitude: Double?,
)
data class ReasonBody(val reason: String = "")
data class ReadBody(val ids: List<Int>? = null)
