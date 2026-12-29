'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Share2 } from 'lucide-react';
import { AppShell } from '@/components/sidebar';
import { Empty, PageHeader } from '@/components/ui';
import { EventFollowUp, EventItem } from '@/lib/data';
import { subscribeEvents, subscribeFollowUps } from '@/lib/realtime-data';

export default function EventReport() {
  const [event, setEvent] = useState<EventItem | null>(null);
  const [report, setReport] = useState<EventFollowUp | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareMessage, setShareMessage] = useState('');

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    const stopEvents = subscribeEvents((items) => setEvent(items.find((item) => item.id === id) || null));
    const stopFollowUps = subscribeFollowUps((items) => {
      setReport(items.find((item) => item.eventId === id) || null);
      setLoading(false);
    });
    return () => {
      stopEvents();
      stopFollowUps();
    };
  }, []);

  async function shareReport() {
    if (!report) return;
    const title = event?.title || 'Event Report';
    const reportUrl = window.location.href;
    const text = [
      `Al-Haq REC — ${title}`,
      event?.date ? `Date: ${event.date}` : '',
      event?.time ? `Time: ${event.time}` : '',
      event?.location ? `Location: ${event.location}` : '',
      `Attendance: ${report.actualAttendance}/${event?.expected || 0}`,
      '',
      `Summary: ${report.summary}`,
      `How it went: ${report.comment}`,
      report.issues ? `Issues: ${report.issues}` : '',
      report.improvements ? `Future improvements: ${report.improvements}` : '',
      '',
      `Full report: ${reportUrl}`,
    ].filter(Boolean).join('\n');

    setShareMessage('');
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: reportUrl });
        setShareMessage('Report ready to share.');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    setShareMessage('WhatsApp opened. Choose the group where you want to share the report.');
  }

  return (
    <AppShell>
      {loading ? <p className="text-sm text-slate-400">Loading report...</p> : !report ? (
        <div className="card p-6"><Empty text="Follow-up report not found." /><Link href="/reports" className="btn-secondary">Back to Reports</Link></div>
      ) : (
        <>
          <PageHeader
            title={event?.title || 'Event Report'}
            subtitle="Event follow-up report"
            action={
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void shareReport()} className="btn-primary">
                  <Share2 size={16} />
                  Share Report
                </button>
                <Link href="/reports" className="btn-secondary">Back to Reports</Link>
              </div>
            }
          />
          {shareMessage && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{shareMessage}</p>}
          <div className="grid gap-5 lg:grid-cols-3">
            <section className="card p-5 lg:col-span-2">
              <h2 className="section-title">Summary</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{report.summary}</p>
              <h2 className="section-title mt-6">How the event went</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{report.comment}</p>
              <h2 className="section-title mt-6">Issues</h2>
              <p className="mt-3 text-sm text-slate-600">{report.issues || 'No issues recorded.'}</p>
              <h2 className="section-title mt-6">Future Improvements</h2>
              <p className="mt-3 text-sm text-slate-600">{report.improvements || 'No improvements recorded.'}</p>
            </section>
            <aside className="card p-5">
              <dl className="space-y-4">
                {[
                  ['Event Date', event?.date || '—'],
                  ['Location', event?.location || '—'],
                  ['Expected Attendance', String(event?.expected || 0)],
                  ['Actual Attendance', String(report.actualAttendance)],
                  ['Submitted By', report.submittedBy || '—'],
                  ['Submitted At', new Date(report.submittedAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })],
                ].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-400">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}
              </dl>
              {report.album && <a href={report.album} target="_blank" rel="noreferrer" className="btn-primary mt-5 w-full">Open Photo Album</a>}
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
}
