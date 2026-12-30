import { useEffect, useRef, useState } from 'react';
import { Camera, Square, Upload, Wand2, X } from 'lucide-react';
import type { AmbitionVideo, UserProfile } from '../shared/types';
import { publishVideo, saveUserProfile, uploadVideoBinary } from '../lib/dataService';

interface VideoRecorderModalProps {
  open: boolean;
  currentUser: UserProfile | null;
  onClose: () => void;
  onPublished: (video: AmbitionVideo, updateProfileIntro: boolean) => void;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

export function VideoRecorderModal({
  open,
  currentUser,
  onClose,
  onPublished,
  onRequireAuth,
  onToast,
}: VideoRecorderModalProps) {
  const [mode, setMode] = useState<'record' | 'upload'>('record');
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = useState('video/webm');
  const [previewUrl, setPreviewUrl] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState('Co-Founder Search');
  const [industry, setIndustry] = useState('Software & AI');
  const [tagsText, setTagsText] = useState('Startups, Collaboration');
  const [visibility, setVisibility] = useState<'public' | 'connections' | 'private'>('public');
  const [setAsProfileIntro, setSetAsProfileIntro] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [scriptSuggestion, setScriptSuggestion] = useState('');
  const [hooks, setHooks] = useState<string[]>([]);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!open) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setRecordedBlob(null);
      setRecording(false);
      setElapsedSec(0);
      setCameraError('');
    }
  }, [open]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev >= 90) {
          stopRecording();
          return 90;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  if (!open) return null;

  const startCameraAndRecord = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play();
      }
      const preferred = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: preferred });
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const mime = rec.mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        setRecordedBlob(blob);
        setRecordedMime(mime);
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      recorderRef.current = rec;
      rec.start(500);
      setElapsedSec(0);
      setRecording(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can switch to Upload File instead.`
          : 'Camera permission denied. Switch to Upload File to select an MP4 or WebM clip.'
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) {
      setCameraError('Please select an MP4, WebM, or MOV video file.');
      return;
    }
    setCameraError('');
    setRecordedBlob(file);
    setRecordedMime(file.type);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setElapsedSec(45);
  };

  const handleImproveScript = async () => {
    const draft = summary.trim() || title.trim() || currentUser?.ambitions || '';
    if (draft.length < 5) {
      onToast('Add a short summary or headline first so the assistant can refine it.');
      return;
    }
    setAiBusy(true);
    try {
      const res = await fetch('/api/ai/improve-intro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentUser?.name || 'Founder',
          headline: currentUser?.headline || '',
          ambitions: currentUser?.ambitions || '',
          skills: currentUser?.skills || [],
          draft,
          targetLengthSec: 45,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'AI Script Coach is unavailable right now.');
      }
      const data = (await res.json()) as { script: string; hooks: string[]; bio?: string };
      setScriptSuggestion(data.script);
      setHooks(data.hooks || []);
      if (data.bio && !summary.trim()) setSummary(data.bio);
      onToast('AI script suggestion ready.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Script coach unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (title.trim().length < 2) {
      onToast('Add a clear title for your video.');
      return;
    }
    setSubmitting(true);
    try {
      let videoUrl = '';
      if (recordedBlob) {
        videoUrl = await uploadVideoBinary(recordedBlob, recordedMime);
      }
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      const published = await publishVideo({
        owner: currentUser,
        title: title.trim(),
        summary: summary.trim(),
        videoUrl,
        posterUrl: currentUser.avatarUrl || '',
        durationSec: Math.max(15, elapsedSec || 30),
        category,
        industry,
        tags,
        visibility,
      });
      if (setAsProfileIntro && videoUrl) {
        await saveUserProfile({
          ...currentUser,
          introVideoUrl: videoUrl,
          introDurationSec: Math.max(15, elapsedSec || 30),
        });
      }
      onPublished(published, setAsProfileIntro && Boolean(videoUrl));
      onToast('Introduction video published.');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to publish video.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/25 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white border border-[#d6ecfc] shadow-2xl rounded-2xl w-full max-w-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-sky-100 bg-sky-50/40">
          <div>
            <h2 className="font-display font-semibold text-base text-[#0f2744]">
              Introduction Video Studio
            </h2>
            <p className="text-xs text-[#4b6584]">
              Record or upload a 15–90 second introduction focused on what you are building.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close studio"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-sky-100/70 text-[#4b6584]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handlePublish(e)} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="flex items-center gap-1 p-1 bg-sky-100/60 border border-sky-200/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setMode('record')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                mode === 'record'
                  ? 'bg-white text-[#0f2744] shadow-sm'
                  : 'text-[#4b6584] hover:text-[#0f2744]'
              }`}
            >
              Record Camera
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                mode === 'upload'
                  ? 'bg-white text-[#0f2744] shadow-sm'
                  : 'text-[#4b6584] hover:text-[#0f2744]'
              }`}
            >
              Upload File
            </button>
          </div>

          {/* Preview / Recorder Box */}
          <div
            className={`rounded-xl overflow-hidden border border-sky-200 aspect-video relative flex items-center justify-center ${
              previewUrl || recording
                ? 'bg-[#0f2744]'
                : 'bg-gradient-to-br from-sky-50 via-white to-sky-100/80'
            }`}
          >
            {previewUrl ? (
              <video src={previewUrl} controls className="w-full h-full object-cover" />
            ) : mode === 'record' ? (
              <>
                <video
                  ref={liveVideoRef}
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${recording ? 'opacity-100' : 'opacity-0'}`}
                />
                {!recording && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[#0f2744] overflow-hidden">
                    <img
                      src="/src/assets/images/founder_recording_intro_1798276805370.jpg"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-sky-50/70 to-white/90" />
                    <div className="relative z-10 flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 shadow-sm flex items-center justify-center text-sky-500">
                        <Camera className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-medium text-[#334e68]">Ready to record your intro in crisp HD</p>
                      <button
                        type="button"
                        onClick={() => void startCameraAndRecord()}
                        className="btn-sky px-4 py-2 rounded-xl text-xs font-medium"
                      >
                        Start 15–90s Recording
                      </button>
                    </div>
                  </div>
                )}
                {recording && (
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#0f2744]/85 backdrop-blur-sm px-4 py-2 rounded-full text-white">
                    <span className="font-mono text-xs tabular-nums">
                      00:{elapsedSec.toString().padStart(2, '0')} / 01:30
                    </span>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Stop
                    </button>
                  </div>
                )}
              </>
            ) : (
              <label className="cursor-pointer flex flex-col items-center justify-center gap-2 p-8 text-[#0f2744] hover:bg-sky-50/70 w-full h-full transition-colors">
                <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 shadow-sm flex items-center justify-center text-sky-500 mb-1">
                  <Upload className="w-6 h-6" />
                </div>
                <span className="text-sm font-semibold">Choose MP4, WebM, or MOV video</span>
                <span className="text-xs text-[#4b6584]">Uploaded securely to Meridian and streamed with range support</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleFileSelect}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {cameraError && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}

          {previewUrl && (
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(previewUrl);
                setPreviewUrl('');
                setRecordedBlob(null);
              }}
              className="text-xs font-medium text-sky-600 hover:underline"
            >
              Discard and re-record
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Video Title
              </label>
              <input
                required
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Building resilient supply chain tools — seeking a technical co-founder"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#334e68]">
                  Summary / Talking Points
                </label>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleImproveScript()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:underline disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5 text-sky-500" />
                  {aiBusy ? 'Refining…' : 'AI Script Coach'}
                </button>
              </div>
              <textarea
                rows={3}
                maxLength={600}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Who you are, what you are building, and the kind of partner you want to meet."
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>

            {scriptSuggestion && (
              <div className="sm:col-span-2 p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                <p className="text-xs font-semibold text-[#0f2744]">
                  Suggested 45-second script
                </p>
                <p className="text-xs text-[#334e68] leading-relaxed">
                  {scriptSuggestion}
                </p>
                {hooks.length > 0 && (
                  <p className="text-xs text-[#4b6584]">
                    Opening hooks: {hooks.join(' · ')}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                <option>Co-Founder Search</option>
                <option>Business Partner</option>
                <option>Startup Teammate</option>
                <option>Investor & Mentor</option>
                <option>Collaborator</option>
                <option>Personal Intro</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Industry
              </label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                <option>Software & AI</option>
                <option>Climate & Energy</option>
                <option>Fintech & Commerce</option>
                <option>Biotech & Health</option>
                <option>Robotics & Hardware</option>
                <option>Education & Design</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Keywords (comma separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334e68] mb-1">
                Visibility
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'connections' | 'private')}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#f4f9ff] border border-sky-200 text-[#0f2744] focus:outline-none focus:ring-2 focus:ring-sky-400/40"
              >
                <option value="public">Public discovery feed</option>
                <option value="connections">Connections only</option>
                <option value="private">Private draft</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#334e68] cursor-pointer">
            <input
              type="checkbox"
              checked={setAsProfileIntro}
              onChange={(e) => setSetAsProfileIntro(e.target.checked)}
              className="rounded border-sky-300 accent-sky-500"
            />
            Also set this as my main profile introduction video
          </label>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-sky-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[#4b6584] hover:bg-sky-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-sky px-5 py-2 rounded-xl text-xs font-medium disabled:opacity-60"
            >
              {submitting ? 'Publishing…' : 'Publish Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
