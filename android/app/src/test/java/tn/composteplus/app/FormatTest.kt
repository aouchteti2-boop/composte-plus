package tn.composteplus.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.formatDateTime
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.isValidPassword
import tn.composteplus.app.data.parseKg
import tn.composteplus.app.data.reference

class FormatTest {
    @Test fun `lit les quantites avec virgule ou point`() {
        assertEquals(12.5, parseKg("12,5")!!, 0.0)
        assertEquals(12.5, parseKg(" 12.5 ")!!, 0.0)
    }
    @Test fun `refuse les quantites invalides`() {
        for (s in listOf("", "0", "-3", "abc", "1,234", "50001", "1e3", "NaN")) assertNull(s, parseKg(s))
    }
    @Test fun `formate en francais`() {
        assertEquals("12,5\u00a0kg", formatKg(12.5))
        assertEquals("–", formatKg(null))
        assertEquals("05/12/2026", formatDate("2026-12-05"))
        assertEquals("01/01/2027 à 00:30", formatDateTime("2026-12-31T23:30:00.000Z"))
        assertEquals("DEC-00042", reference("DEC", 42))
    }
    @Test fun `controle le mot de passe`() {
        assertTrue(isValidPassword("Secret123"))
        assertFalse(isValidPassword("secret"))
        assertFalse(isValidPassword("12345678"))
    }
}
