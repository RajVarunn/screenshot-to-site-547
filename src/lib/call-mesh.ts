/**
 * Browser-to-browser video between everyone in the call (a "mesh": each pair connects
 * directly). The host laptop only relays the small setup messages; video never touches it.
 *
 * To avoid both sides calling each other at once, the participant with the smaller id
 * always makes the offer. No STUN/TURN servers: everyone is on the same Wi-Fi.
 */
type Link = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[] };
type Signal = (to: string, type: "offer" | "answer" | "candidate", data: unknown) => Promise<void>;

export class CallMesh {
  private links = new Map<string, Link>();
  private closed = false;

  constructor(
    private me: string,
    private local: MediaStream | null,
    private signal: Signal,
    private onRemote: (peerId: string, stream: MediaStream | null) => void,
  ) {}

  /** Connect to new participants and drop ones who left. */
  sync(peerIds: string[]) {
    if (this.closed) return;
    const others = peerIds.filter((id) => id !== this.me);
    for (const id of others) if (!this.links.has(id) && this.me < id) void this.call(id);
    for (const id of [...this.links.keys()]) if (!others.includes(id)) this.drop(id);
  }

  async handle(msg: { from: string; type: string; data: unknown }) {
    if (this.closed) return;
    const id = msg.from;
    try {
      if (msg.type === "offer") {
        this.drop(id); // a fresh offer replaces any half-finished link
        const link = this.make(id);
        await link.pc.setRemoteDescription(msg.data as RTCSessionDescriptionInit);
        await this.flush(link);
        const answer = await link.pc.createAnswer();
        await link.pc.setLocalDescription(answer);
        await this.signal(id, "answer", { type: answer.type, sdp: answer.sdp });
      } else if (msg.type === "answer") {
        const link = this.links.get(id);
        if (link && link.pc.signalingState === "have-local-offer") {
          await link.pc.setRemoteDescription(msg.data as RTCSessionDescriptionInit);
          await this.flush(link);
        }
      } else if (msg.type === "candidate") {
        const link = this.links.get(id);
        const cand = msg.data as RTCIceCandidateInit;
        if (!link) return;
        if (link.pc.remoteDescription) await link.pc.addIceCandidate(cand);
        else link.pending.push(cand);
      } else if (msg.type === "left") {
        this.drop(id);
      }
    } catch (e) {
      console.error("call link", id, e);
    }
  }

  close() {
    this.closed = true;
    for (const id of [...this.links.keys()]) this.drop(id);
  }

  private make(id: string): Link {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const link: Link = { pc, pending: [] };
    this.links.set(id, link);
    this.local?.getTracks().forEach((t) => pc.addTrack(t, this.local as MediaStream));
    pc.ontrack = (e) => this.onRemote(id, e.streams[0] ?? new MediaStream([e.track]));
    pc.onicecandidate = (e) => {
      if (e.candidate) void this.signal(id, "candidate", e.candidate.toJSON());
    };
    pc.onconnectionstatechange = () => {
      // "failed": drop it; the offering side reconnects on its next sync.
      if (pc.connectionState === "failed" && this.links.get(id)?.pc === pc) this.drop(id);
    };
    return link;
  }

  private async call(id: string) {
    const link = this.make(id);
    const offer = await link.pc.createOffer();
    await link.pc.setLocalDescription(offer);
    await this.signal(id, "offer", { type: offer.type, sdp: offer.sdp });
  }

  private async flush(link: Link) {
    for (const c of link.pending.splice(0)) await link.pc.addIceCandidate(c);
  }

  private drop(id: string) {
    const link = this.links.get(id);
    if (!link) return;
    link.pc.close();
    this.links.delete(id);
    this.onRemote(id, null);
  }
}
