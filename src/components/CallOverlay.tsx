import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';

interface CallState {
  status: 'idle' | 'calling' | 'incoming' | 'connected';
  peerUid: string;
  peerName: string;
  mode: 'audio' | 'video';
  incomingOffer?: RTCSessionDescriptionInit;
}

interface CallOverlayProps {
  call: CallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onDecline: () => void;
  onHangup: () => void;
}

export function CallOverlay({
  call,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onHangup,
}: CallOverlayProps) {
  const localRef = useRef<HTMLVideoElement | null>(null);
  const remoteRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);

  useEffect(() => {
    if (localRef.current && localStream) {
      localRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteRef.current && remoteStream) {
      remoteRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  if (call.status === 'idle') return null;

  const toggleMute = () => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((t) => {
      t.enabled = muted;
    });
    setMuted(!muted);
  };

  const toggleVideo = () => {
    if (!localStream) return;
    localStream.getVideoTracks().forEach((t) => {
      t.enabled = videoOff;
    });
    setVideoOff(!videoOff);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-sky-950/30 backdrop-blur-md p-4">
      <div className="w-full max-w-2xl bg-white border border-[#d6ecfc] shadow-2xl rounded-2xl overflow-hidden text-[#0f2744]">
        <div
          className={`relative aspect-video flex items-center justify-center ${
            remoteStream
              ? 'bg-[#0f2744]'
              : 'bg-gradient-to-br from-sky-50 via-white to-sky-100/80'
          }`}
        >
          <video ref={remoteRef} autoPlay playsInline className="w-full h-full object-cover" />
          {!remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6">
              <div className="w-14 h-14 rounded-full bg-white border border-sky-200 shadow-sm flex items-center justify-center text-sky-500">
                {call.mode === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
              </div>
              <p className="font-display font-semibold text-xl text-[#0f2744]">{call.peerName}</p>
              <p className="text-xs text-[#4b6584]">
                {call.status === 'incoming'
                  ? `Incoming ${call.mode} call`
                  : call.status === 'calling'
                  ? `Ringing (${call.mode})…`
                  : 'Connected'}
              </p>
            </div>
          )}

          {call.mode === 'video' && localStream && (
            <video
              ref={localRef}
              autoPlay
              muted
              playsInline
              className="w-36 h-24 object-cover rounded-xl border-2 border-white shadow-md absolute bottom-4 right-4 bg-[#0f2744]"
            />
          )}
        </div>

        <div className="p-5 flex items-center justify-center gap-4 bg-white border-t border-sky-100">
          {call.status === 'incoming' ? (
            <>
              <button
                type="button"
                onClick={onAccept}
                className="btn-sky px-5 py-2.5 rounded-full text-xs font-medium"
              >
                Accept Call
              </button>
              <button
                type="button"
                onClick={onDecline}
                className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
              >
                Decline
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  muted
                    ? 'bg-rose-600 text-white'
                    : 'bg-sky-50 border border-sky-200 text-[#0f2744] hover:bg-sky-100'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              {call.mode === 'video' && (
                <button
                  type="button"
                  onClick={toggleVideo}
                  aria-label={videoOff ? 'Turn camera on' : 'Turn camera off'}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                    videoOff
                      ? 'bg-rose-600 text-white'
                      : 'bg-sky-50 border border-sky-200 text-[#0f2744] hover:bg-sky-100'
                  }`}
                >
                  {videoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={onHangup}
                aria-label="End call"
                className="w-12 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
