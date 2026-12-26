package cardrive.privacy
import android.graphics.*
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.TimeUnit

class PrivacyModule : Module() {
 override fun definition() = ModuleDefinition {
  Name("CarPrivacy")
  AsyncFunction("mask") { uri:String ->
   val cache=requireNotNull(appContext.reactContext).cacheDir
   val src=File(requireNotNull(Uri.parse(uri).path)).canonicalFile
   require(src.path.startsWith(cache.canonicalPath+"/"))
   val bitmap=requireNotNull(BitmapFactory.decodeFile(src.path))
   val input=InputImage.fromBitmap(bitmap,0)
   val faces=FaceDetection.getClient(FaceDetectorOptions.Builder().setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE).setMinFaceSize(0.05f).build())
   val text=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
   try {
    val areas=Tasks.await(faces.process(input),15,TimeUnit.SECONDS).map{it.boundingBox}+
     Tasks.await(text.process(input),15,TimeUnit.SECONDS).textBlocks.flatMap{it.lines}.mapNotNull{it.boundingBox}
    val out=bitmap.copy(Bitmap.Config.ARGB_8888,true)
    val canvas=Canvas(out)
    val paint=Paint().apply{color=Color.BLACK}
    for(area in areas){
     val box=Rect(area)
     box.inset(-maxOf(12,box.width()/4),-maxOf(12,box.height()/2))
     canvas.drawRect(box,paint)
    }
    val file=File.createTempFile("masked",".jpg",cache)
    file.outputStream().use{check(out.compress(Bitmap.CompressFormat.JPEG,85,it))}
    Uri.fromFile(file).toString()
   } finally { faces.close();text.close();bitmap.recycle() }
  }
 }
}
