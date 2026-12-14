package com.manishpaswan.fuelmanager.ui

import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.manishpaswan.fuelmanager.data.sync.SyncWorker
import com.manishpaswan.fuelmanager.ui.theme.FuelManagerTheme
import java.io.File
import java.io.FileOutputStream

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SyncWorker.schedule(applicationContext)
        setContent {
            var darkTheme by remember { mutableStateOf(false) }
            FuelManagerTheme(darkTheme = darkTheme) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    ManagerHeaderSample(
                        managerName = "Manish Paswan",
                        designation = "Station Manager",
                        photoPath = null,
                        onToggleTheme = { darkTheme = !darkTheme }
                    )
                }
            }
        }
    }

    fun exportDailySalesPdf(outputFile: File, title: String, lines: List<String>) {
        val doc = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create()
        val page = doc.startPage(pageInfo)
        val canvas = page.canvas
        val paint = Paint().apply { textSize = 14f }
        canvas.drawText("Manish Paswan Petrol Pump — $title", 40f, 50f, paint)
        var y = 85f
        lines.forEach { line ->
            canvas.drawText(line, 40f, y, paint)
            y += 22f
        }
        doc.finishPage(page)
        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
    }
}

@Composable
fun ManagerHeaderSample(
    managerName: String,
    designation: String,
    photoPath: String?,
    onToggleTheme: () -> Unit
) {
    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        Card(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (photoPath != null) {
                    AsyncImage(
                        model = photoPath,
                        contentDescription = "$managerName photograph",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.size(64.dp).clip(CircleShape)
                            .border(2.dp, MaterialTheme.colorScheme.primary, CircleShape)
                    )
                } else {
                    Box(
                        modifier = Modifier.size(64.dp).clip(CircleShape)
                            .border(2.dp, MaterialTheme.colorScheme.primary, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(managerName.take(2))
                    }
                }
                Spacer(modifier = Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(managerName, style = MaterialTheme.typography.titleMedium)
                    Text("$designation · Manish Paswan Petrol Pump", style = MaterialTheme.typography.bodySmall)
                }
                TextButton(onClick = onToggleTheme) {
                    Text("Theme")
                }
            }
        }
    }
}
