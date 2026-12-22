package uz.qasso.printer

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.ceil
import kotlin.math.max

/**
 * Рисует чек картинкой и переводит её в команды принтера (ESC/POS).
 * Картинкой, а не текстом: дешёвые принтеры по-разному понимают кириллицу, а картинку печатают все.
 *
 * Строки чека приходят из приложения (src/lib/receipt.ts):
 *  text — текст с переносом (s, size, bold, align: l | c | r)
 *  pair — слева название, справа сумма (l, r, size, bold)
 *  line — пунктир, gap — пустое место (h, в точках)
 */
internal object ReceiptRenderer {
  private const val GAP = 6
  private const val STRIP = 128 // высота одной порции картинки: у простых принтеров мало памяти

  private class Block(val height: Int, val draw: (Canvas, Float) -> Unit)

  fun render(rowsJson: String, width: Int): Bitmap {
    val rows = JSONArray(rowsJson)
    val blocks = (0 until rows.length()).map { block(rows.getJSONObject(it), width) }
    val height = max(1, blocks.sumOf { it.height })
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(Color.WHITE)
    var y = 0f
    for (b in blocks) {
      b.draw(canvas, y)
      y += b.height
    }
    return bitmap
  }

  private fun paint(row: JSONObject) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.BLACK
    textSize = when (row.optString("size", "m")) {
      "s" -> 20f
      "l" -> 30f
      "xl" -> 60f
      else -> 24f
    }
    typeface = if (row.optBoolean("bold")) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
  }

  private fun layout(text: String, paint: TextPaint, width: Int, align: Layout.Alignment): StaticLayout =
    StaticLayout.Builder.obtain(text, 0, text.length, paint, max(1, width))
      .setAlignment(align)
      .setIncludePad(false)
      .build()

  private fun drawLayout(canvas: Canvas, l: StaticLayout, x: Float, y: Float) {
    canvas.save()
    canvas.translate(x, y)
    l.draw(canvas)
    canvas.restore()
  }

  private fun block(row: JSONObject, width: Int): Block = when (row.optString("t")) {
    "text" -> {
      val align = when (row.optString("align", "l")) {
        "c" -> Layout.Alignment.ALIGN_CENTER
        "r" -> Layout.Alignment.ALIGN_OPPOSITE
        else -> Layout.Alignment.ALIGN_NORMAL
      }
      val l = layout(row.optString("s"), paint(row), width, align)
      Block(l.height + GAP) { c, y -> drawLayout(c, l, 0f, y) }
    }
    "pair" -> {
      val p = paint(row)
      val right = row.optString("r")
      val rightWidth = ceil(p.measureText(right)).toInt()
      val l = layout(row.optString("l"), p, width - rightWidth - 14, Layout.Alignment.ALIGN_NORMAL)
      val r = layout(right, p, rightWidth + 2, Layout.Alignment.ALIGN_NORMAL)
      Block(max(l.height, r.height) + GAP) { c, y ->
        drawLayout(c, l, 0f, y)
        drawLayout(c, r, (width - rightWidth).toFloat(), y)
      }
    }
    "line" -> {
      val p = Paint().apply {
        color = Color.BLACK
        strokeWidth = 2f
        style = Paint.Style.STROKE
        pathEffect = DashPathEffect(floatArrayOf(8f, 6f), 0f)
      }
      Block(20) { c, y -> c.drawLine(0f, y + 8f, width.toFloat(), y + 8f, p) }
    }
    else -> Block(max(0, row.optInt("h", 12))) { _, _ -> }
  }

  /** Картинка → порции команд GS v 0. cut — отрезать ленту (у принтеров 80 мм). */
  fun toEscPos(bitmap: Bitmap, cut: Boolean): List<ByteArray> {
    val width = bitmap.width
    val rowBytes = (width + 7) / 8
    val out = ArrayList<ByteArray>()
    out.add(byteArrayOf(0x1B, 0x40)) // сброс принтера
    val pixels = IntArray(width * STRIP)
    var top = 0
    while (top < bitmap.height) {
      val h = minOf(STRIP, bitmap.height - top)
      bitmap.getPixels(pixels, 0, width, 0, top, width, h)
      val chunk = ByteArrayOutputStream(8 + rowBytes * h)
      chunk.write(
        byteArrayOf(
          0x1D, 0x76, 0x30, 0x00,
          (rowBytes and 0xFF).toByte(), (rowBytes shr 8).toByte(),
          (h and 0xFF).toByte(), (h shr 8).toByte()
        )
      )
      for (y in 0 until h) {
        for (bx in 0 until rowBytes) {
          var b = 0
          for (bit in 0 until 8) {
            val x = bx * 8 + bit
            if (x < width) {
              val c = pixels[y * width + x]
              val lum = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000
              if (lum < 150) b = b or (0x80 shr bit)
            }
          }
          chunk.write(b)
        }
      }
      out.add(chunk.toByteArray())
      top += h
    }
    out.add(byteArrayOf(0x1B, 0x64, 0x03)) // промотать ленту, чтобы чек можно было оторвать
    if (cut) out.add(byteArrayOf(0x1D, 0x56, 0x42, 0x00))
    return out
  }
}
