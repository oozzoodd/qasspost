package uz.qasso.printer

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.Build
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.UUID

/** Печать чеков на Bluetooth-принтер. Принтер заранее сопрягают в настройках Bluetooth телефона. */
class QassoPrinterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val adapter: BluetoothAdapter?
    get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  private val lock = Mutex() // два чека одновременно не печатаем

  override fun definition() = ModuleDefinition {
    Name("QassoPrinter")

    // none — в устройстве нет Bluetooth, off — выключен, on — включён
    Function("state") {
      val a = adapter
      if (a == null) "none" else if (a.isEnabled) "on" else "off"
    }

    AsyncFunction("paired") Coroutine { ->
      withContext(Dispatchers.IO) { pairedDevices() }
    }

    // Как чек будет выглядеть на бумаге (PNG в base64)
    AsyncFunction("preview") Coroutine { rows: String, width: Int ->
      withContext(Dispatchers.Default) {
        val bitmap = ReceiptRenderer.render(rows, width)
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
      }
    }

    AsyncFunction("print") Coroutine { address: String, rows: String, width: Int, cut: Boolean ->
      lock.withLock {
        withContext(Dispatchers.IO) { send(address, rows, width, cut) }
      }
    }
  }

  private fun requireReady(): BluetoothAdapter {
    val a = adapter ?: throw CodedException("NO_BLUETOOTH", "No Bluetooth on this device", null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      throw CodedException("NO_PERMISSION", "BLUETOOTH_CONNECT is not granted", null)
    }
    if (!a.isEnabled) throw CodedException("BLUETOOTH_OFF", "Bluetooth is off", null)
    return a
  }

  @SuppressLint("MissingPermission")
  private fun pairedDevices(): List<Map<String, Any>> =
    requireReady().bondedDevices.orEmpty().map { d ->
      mapOf(
        "name" to (d.name ?: d.address),
        "address" to d.address,
        "printer" to (d.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.IMAGING)
      )
    }

  @SuppressLint("MissingPermission")
  private suspend fun send(address: String, rows: String, width: Int, cut: Boolean) {
    val device = requireReady().bondedDevices.orEmpty().firstOrNull { it.address == address }
      ?: throw CodedException("NOT_PAIRED", "Printer is not paired", null)
    val bitmap = ReceiptRenderer.render(rows, width)
    val chunks = ReceiptRenderer.toEscPos(bitmap, cut)
    val socket = connect(device)
    try {
      val out = socket.outputStream
      for (chunk in chunks) {
        out.write(chunk)
        out.flush()
        delay(20) // даём простому принтеру разобрать порцию
      }
      // не закрываем связь, пока принтер не забрал весь чек, иначе конец обрежется
      delay(500L + bitmap.height * 2L)
    } catch (e: IOException) {
      throw CodedException("PRINT_FAILED", "Connection lost while printing", e)
    } finally {
      try {
        socket.close()
      } catch (_: IOException) {
      }
    }
  }

  // Обычное соединение, а если принтер его не принимает — без шифрования (так работают многие дешёвые)
  @SuppressLint("MissingPermission")
  private fun connect(device: BluetoothDevice): BluetoothSocket {
    var last: IOException? = null
    val attempts = listOf<() -> BluetoothSocket>(
      { device.createRfcommSocketToServiceRecord(SPP) },
      { device.createInsecureRfcommSocketToServiceRecord(SPP) }
    )
    for (open in attempts) {
      var socket: BluetoothSocket? = null
      try {
        socket = open()
        socket.connect()
        return socket
      } catch (e: IOException) {
        last = e
        try {
          socket?.close()
        } catch (_: IOException) {
        }
      }
    }
    throw CodedException("CONNECT_FAILED", "Cannot connect to the printer", last)
  }

  companion object {
    private val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
  }
}
