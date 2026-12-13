// SPDX-License-Identifier: AGPL-3.0-only
// Runs the unmodified pinned Android scanner core on the JVM; never an app edit.
package com.dash1971.maia_chess
import java.security.MessageDigest
import java.nio.ByteBuffer
import java.nio.ByteOrder
fun main() {
    val core=BoardScanCore
    fun image(w:Int,h:Int)=BoardScanCore.Image(w,h,IntArray(w*h){i->val x=i%w;val y=i/w;(((x*17+y*3)%256) shl 16) or (((x*7+y*19)%256) shl 8) or ((x*11+y*13)%256)})
    fun hash(bytes:ByteArray)=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it)}
    fun report(name:String,value:Any) {
        val pixels=(value as BoardScanCore.Image).rgb
        val bytes=ByteBuffer.allocate(pixels.size*4).order(ByteOrder.LITTLE_ENDIAN).apply{asIntBuffer().put(pixels)}.array()
        println("{\"name\":\"$name\",\"width\":${value.width},\"height\":${value.height},\"sha256\":\"${hash(bytes)}\"}")
    }
    val imageClass=BoardScanCore.Image::class.java
    fun call(name:String,types:Array<Class<*>>,vararg args:Any):Any = core::class.java.getDeclaredMethod(name,*types).apply{isAccessible=true}.invoke(core,*args)
    val small=image(71,53)
    report("window-small",call("window",arrayOf(imageClass,Double::class.javaPrimitiveType!!,Double::class.javaPrimitiveType!!,Double::class.javaPrimitiveType!!),small,31.4,21.7,90.2))
    report("window-large",call("window",arrayOf(imageClass,Double::class.javaPrimitiveType!!,Double::class.javaPrimitiveType!!,Double::class.javaPrimitiveType!!),image(503,337),214.7,141.3,591.5))
    report("resize",call("resizeArea",arrayOf(imageClass,Double::class.javaPrimitiveType!!),small,.37))
    report("blur",call("blur",arrayOf(imageClass,Double::class.javaPrimitiveType!!),small,1.23))
    val corners=listOf(BoardScanCore.Point(5.3,4.7),BoardScanCore.Point(66.2,2.9),BoardScanCore.Point(69.1,46.7),BoardScanCore.Point(1.2,51.0))
    report("rectify-small",call("rectify",arrayOf(imageClass,List::class.java),small,corners))
    val bigCorners=listOf(BoardScanCore.Point(2.1,3.7),BoardScanCore.Point(498.2,1.9),BoardScanCore.Point(492.8,332.9),BoardScanCore.Point(1.3,335.0))
    report("rectify-large",call("rectify",arrayOf(imageClass,List::class.java),image(503,337),bigCorners))
    for(turns in 0..3)for(bottom in listOf(false,true)) {
        val squares=FloatArray(4*13*64){i->((i*17+23)%113-56)/9f}
        val rotation=FloatArray(16){i-> if(i%4==(turns-i/4+4)%4) 6f else -6f}
        val white=FloatArray(4){if(bottom)3f else -3f}
        val reading=core.decode(squares,rotation,white,corners)
        println("{\"name\":\"decode-$turns-$bottom\",\"placement\":\"${reading.placement}\",\"turns\":${reading.turns},\"whiteAtBottom\":${reading.whiteAtBottom},\"confidence\":${reading.confidence.joinToString(prefix="[",postfix="]")}}")
    }
}
