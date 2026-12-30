package et.dimts.app

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import java.util.Calendar
import org.json.JSONArray
import org.json.JSONObject

/**
 * Rings at the time of a task, whether the app is open or not. The page hands over the whole list whenever it changes;
 * one alarm is set for the next of them, and again after each one, after a restart of the phone and after an update.
 */
class Reminders : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val id = i.getStringExtra("id")
        if (id != null && (i.action == DONE || i.action == LATER)) synchronized(Reminders) {
            val p = prefs(c)
            if (i.action == DONE) p.edit().putString("done", JSONArray(p.getString("done", "[]")).put(id).toString()).commit()
            else p.edit().putString("snooze", JSONArray(p.getString("snooze", "[]")).put(JSONObject().put("id", id).put("text", i.getStringExtra("text")).put("at", System.currentTimeMillis() + 600000)).toString()).commit()
            c.getSystemService(NotificationManager::class.java).cancel(id, 1)
        }
        plan(c)
    }

    companion object {
        private const val DONE = "et.dimts.app.DONE"
        private const val LATER = "et.dimts.app.LATER"
        private const val RING = "et.dimts.app.RING"
        private fun prefs(c: Context) = c.getSharedPreferences("reminders", 0)
        private fun list(s: String?) = JSONArray(s ?: "[]").let { a -> (0 until a.length()).map { a.getJSONObject(it) } }

        /** The page's list. What it no longer has does not ring any more. */
        fun put(c: Context, list: JSONArray, labels: JSONObject) = synchronized(this) {
            val p = prefs(c)
            val now = System.currentTimeMillis()
            val rung = p.getStringSet("rung", emptySet())!!
            val keep = JSONArray()
            for (r in list(list.toString())) {
                if (r.getString("repeat").isNotEmpty()) while (r.getLong("at") <= now - 60000) next(r)
                // long over: the page shows it as due. Only just now: it still has to ring
                if (r.getLong("at") > now - 60000 && mark(r) !in rung) keep.put(r)
            }
            val ids = list(list.toString()).map { it.getString("id") }.toSet()
            val snooze = JSONArray(list(p.getString("snooze", null)).filter { it.getString("id") in ids })
            p.edit().putString("list", keep.toString()).putString("snooze", snooze.toString()).putString("labels", labels.toString()).commit()
            plan(c)
        }
        fun takeDone(c: Context): String = synchronized(this) {
            val s = prefs(c).getString("done", "[]")!!
            if (s != "[]") prefs(c).edit().remove("done").commit()
            s
        }
        private fun mark(r: JSONObject) = "${r.getLong("at")} ${r.getString("id")}"
        private fun next(r: JSONObject) {
            val d = Calendar.getInstance().apply { timeInMillis = r.getLong("at"); add(Calendar.DATE, if (r.getString("repeat") == "daily") 1 else 7) }
            r.put("at", d.timeInMillis)
        }

        /** Rings what is due, and sets the alarm for the next. */
        fun plan(c: Context): Unit = synchronized(this) {
            val p = prefs(c)
            val now = System.currentTimeMillis()
            val rung = p.getStringSet("rung", emptySet())!!.filter { it.substringBefore(' ').toLong() > now - 7 * 86400000L }.toMutableSet()
            val stay = JSONArray()
            for (r in list(p.getString("list", null))) {
                if (r.getLong("at") > now) { stay.put(r); continue }
                show(c, r, p.getString("labels", "{}")!!)
                rung += mark(r)
                if (r.getString("repeat").isNotEmpty()) { while (r.getLong("at") <= now) next(r); stay.put(r) }
            }
            val (due, later) = list(p.getString("snooze", null)).partition { it.getLong("at") <= now }
            due.forEach { show(c, it, p.getString("labels", "{}")!!) }
            p.edit().putString("list", stay.toString()).putString("snooze", JSONArray(later).toString()).putStringSet("rung", rung).commit()

            val alarms = c.getSystemService(AlarmManager::class.java)
            val ring = PendingIntent.getBroadcast(c, 0, Intent(c, Reminders::class.java).setAction(RING), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val at = (list(stay.toString()) + later).minOfOrNull { it.getLong("at") }
            if (at == null) { alarms.cancel(ring); return@synchronized }
            // to the minute, also while the phone sleeps
            if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
        }

        @Suppress("DEPRECATION")
        private fun show(c: Context, r: JSONObject, names: String) {
            val labels = JSONObject(names)
            val m = c.getSystemService(NotificationManager::class.java)
            val id = r.getString("id")
            val b = if (Build.VERSION.SDK_INT >= 26) {
                m.createNotificationChannel(NotificationChannel("reminders", labels.optString("channel", "Reminders"), NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
                Notification.Builder(c, "reminders")
            } else Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
            // the address tells the buttons of one reminder from those of another
            fun act(what: String) = PendingIntent.getBroadcast(c, 0, Intent(c, Reminders::class.java).setAction(what).setData(Uri.fromParts("dimts", id, null)).putExtra("id", id).putExtra("text", r.getString("text")),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            m.notify(id, 1, b.setSmallIcon(R.drawable.ic_bell).setColor(0xFF00684A.toInt()).setContentTitle(r.getString("text")).setContentText(labels.optString("channel"))
                .setStyle(Notification.BigTextStyle().bigText(labels.optString("channel"))).setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true).setShowWhen(true).setWhen(r.getLong("at"))
                .setContentIntent(PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE))
                .addAction(Notification.Action.Builder(null, labels.optString("done", "Done"), act(DONE)).build())
                .addAction(Notification.Action.Builder(null, labels.optString("later", "+10 min"), act(LATER)).build()).build())
        }
    }
}
