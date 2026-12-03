import { createClient } from "npm:@supabase/supabase-js@2";

type ReminderJob = {
  id: string;
  email: string;
  event_title: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
};

const htmlEscapeMap: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => htmlEscapeMap[char]);

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "POST required." }, { status: 405 });
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("REMINDER_FROM_EMAIL");
  if (!cronSecret || !resendApiKey || !fromEmail) {
    return Response.json({ error: "Reminder delivery is not configured." }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: "Supabase service credentials are not configured." }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: jobs, error: claimError } = await supabase.rpc(
    "claim_event_reminder_jobs",
    { p_limit: 100 },
  );
  if (claimError) {
    return Response.json({ error: `Could not claim reminders: ${claimError.message}` }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;
  const results: Array<{ id: string; status: string }> = [];
  for (const job of (jobs || []) as ReminderJob[]) {
    const startsAt = new Date(`${job.event_date}T${job.event_time || "09:00:00"}Z`);
    const dateText = new Intl.DateTimeFormat("en-GH", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: "Africa/Accra",
    }).format(startsAt);
    const eventTitle = escapeHtml(job.event_title);
    const eventLocation = job.location ? escapeHtml(job.location) : "";
    let deliveryError: string | null = null;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${resendApiKey}`,
          "content-type": "application/json",
          "idempotency-key": `geosoc-event-reminder-${job.id}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [job.email],
          subject: `Reminder: ${job.event_title} is coming up`,
          html: `<p>This is a reminder about your GEOSOC UCC event registration.</p><h2>${eventTitle}</h2><p>${escapeHtml(dateText)}</p>${eventLocation ? `<p>${eventLocation}</p>` : ""}<p>See you there.</p>`,
          text: `This is a reminder about your GEOSOC UCC event registration.\n\n${job.event_title}\n${dateText}${job.location ? `\n${job.location}` : ""}\n\nSee you there.`,
        }),
      });
      if (!response.ok) {
        deliveryError = `Resend returned ${response.status}: ${(await response.text()).slice(0, 500)}`;
      }
    } catch (error) {
      deliveryError = error instanceof Error ? error.message : "Resend request failed.";
    }

    const update = deliveryError
      ? await supabase.from("event_reminder_deliveries").update({
        status: "failed",
        last_error: deliveryError,
        next_attempt_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      }).eq("id", job.id)
      : await supabase.from("event_reminder_deliveries").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        last_error: null,
      }).eq("id", job.id);

    if (update.error) {
      console.error(`Could not record reminder result for ${job.id}:`, update.error.message);
      results.push({ id: job.id, status: "result_update_failed" });
      failed++;
    } else if (deliveryError) {
      console.error(`Reminder delivery failed for ${job.id}:`, deliveryError);
      results.push({ id: job.id, status: "failed" });
      failed++;
    } else {
      results.push({ id: job.id, status: "sent" });
      sent++;
    }
  }

  return Response.json({ claimed: results.length, sent, failed, results });
});
