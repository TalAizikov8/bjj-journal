import { notFound } from "next/navigation";
import { TechniqueForm } from "@/components/technique-form";
import { Uploader } from "@/components/uploader";
import { VideoFramePicker } from "@/components/video-frame-picker";
import { deleteImageAction, deleteVideoAction, setCoverAction, updateVideoAction } from "@/lib/actions/content";
import { writerContext } from "@/lib/guard";
import { NotFoundError } from "@/lib/errors";
import { VIDEO_TYPES } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { directUploads } from "@/lib/storage";
import { listInstructionals } from "@/lib/services/instructionals";
import { listImages, listVideos } from "@/lib/services/media";
import { systemTree } from "@/lib/services/taxonomy";
import { requireVisibleTechnique, techniqueChoices, techniqueRelations, techniqueTaxonomy } from "@/lib/services/techniques";

export const dynamic = "force-dynamic";

export default async function EditTechniquePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await writerContext();
  const { slug } = await params;
  let resolved;
  try {
    resolved = requireVisibleTechnique(user, slug);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const technique = resolved.technique;
  const settings = getSettings();
  const taxonomy = techniqueTaxonomy(technique.id);
  const relations = techniqueRelations(technique.id).filter((item) => item.outgoing);
  const videos = listVideos(technique.id);
  const instructionals = listInstructionals(false);
  const images = listImages(technique.id);
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Edit technique</div>
          <h1>{technique.name}</h1>
        </div>
      </header>
      <TechniqueForm
        techniqueId={technique.id}
        systems={systemTree({ includeArchived: true })}
        techniques={techniqueChoices(user)}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
        initial={{
          name: technique.name,
          slug: technique.slug,
          alternateNames: technique.alternateNames.join(", "),
          summary: technique.summary,
          explanation: technique.explanation,
          steps: technique.steps.length ? technique.steps : [{ text: "" }],
          keyDetails: technique.keyDetails.join("\n"),
          commonMistakes: technique.commonMistakes.join("\n"),
          techniqueTypes: technique.techniqueTypes,
          giStatus: technique.giStatus,
          difficulty: technique.difficulty,
          status: technique.status,
          systemIds: taxonomy.systems.map((item) => item.id),
          primarySystemId: taxonomy.systems.find((item) => item.is_primary)?.id || "",
          systemPositions: Object.fromEntries(taxonomy.systems.map((item) => [item.id, item.position ? String(item.position) : ""])),
          tagNames: taxonomy.tags.map((item) => item.name).join(", "),
          relations: relations.map((item) => ({ targetId: item.technique.id, type: item.type, notes: item.notes })),
        }}
      />
      <section className="card stack" id="media">
        <div className="kicker">Video</div>
        <p className="help">{settings.uploadHelp}</p>
        <Uploader techniqueId={technique.id} kind="video" label="Upload an MP4 or WebM" accept="video/mp4,video/webm,.mp4,.webm" maxMb={settings.maxVideoUploadMb} direct={directUploads()} captureStill={!technique.coverMediaId} extra={{ videoType: "main", title: technique.name }} />
        <p className="help">The library uses a frame from the video as its still. Scrub to the moment you want, then use that frame.</p>
        {technique.coverMediaId ? (
          <div className="row">
            <img src={`/api/media/images/${technique.coverMediaId}`} alt="" style={{ width: 220, borderRadius: 12 }} />
            <p className="meta">This is the still shown in the library.</p>
          </div>
        ) : videos.length ? <p className="meta">No still yet. A frame is taken from the video when it can be read.</p> : null}
        {videos.map((video, index) => (
          <div key={video.id} className="card stack">
            <VideoFramePicker
              src={`/api/media/videos/${video.id}`}
              techniqueId={technique.id}
              alt={video.title || technique.name}
              autoGrab={!technique.coverMediaId && index === 0}
            />
          <form className="stack" action={async (formData) => {
            "use server";
            const notes = String(formData.get("notes") || "").split("\n").map((line) => {
              const match = /^(\d+):(\d+)\s+(.+)$/.exec(line.trim());
              if (!match) return null;
              return { seconds: Number(match[1]) * 60 + Number(match[2]), note: match[3] };
            }).filter((note): note is { seconds: number; note: string } => Boolean(note));
            await updateVideoAction({
              id: video.id,
              title: String(formData.get("title") || video.title),
              videoType: String(formData.get("videoType") || video.video_type) as "main",
              description: String(formData.get("description") || ""),
              notes,
              isPrimary: formData.get("primary") === "1",
              instructionalId: String(formData.get("instructionalId") || "") || null,
            });
          }}>
            <label className="field"><span>Title</span><input className="input" name="title" defaultValue={video.title} /></label>
            <label className="field"><span>Label</span>
              <select className="select" name="videoType" defaultValue={video.video_type}>
                {VIDEO_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="field"><span>Instructional</span>
              <select className="select" name="instructionalId" defaultValue={video.instructional_id || ""}>
                <option value="">Not from an instructional</option>
                {instructionals.map((item) => (
                  <option key={item.id} value={item.id}>{item.instructor ? `${item.name} · ${item.instructor}` : item.name}</option>
                ))}
              </select>
            </label>
            <label className="check"><input type="checkbox" name="primary" value="1" defaultChecked={video.isPrimary} /> Primary demonstration</label>
            <label className="field"><span>Timestamp notes, one per line, like 0:32 Grip detail</span>
              <textarea className="textarea" name="notes" defaultValue={video.notes.map((note) => `${Math.floor(note.seconds / 60)}:${String(note.seconds % 60).padStart(2, "0")} ${note.note}`).join("\n")} />
            </label>
            <div className="row">
              <button className="btn btn-small" type="submit">Save video details</button>
              <button className="btn btn-ghost btn-small" formAction={async () => { "use server"; await deleteVideoAction(video.id); }} type="submit">Remove video</button>
            </div>
          </form>
          </div>
        ))}
        <Uploader techniqueId={technique.id} kind="image" label="Upload a still or diagram" accept="image/jpeg,image/png,image/webp,image/gif" maxMb={settings.maxImageUploadMb} direct={directUploads()} extra={{ alt: technique.name }} />
        <div className="row">
          {images.map((image) => (
            <div key={image.id} className="stack">
              <img src={`/api/media/images/${image.id}`} alt={image.alt_text} style={{ width: 180, borderRadius: 12 }} />
              <p className="meta">{image.media_type === "video_still" ? "Still from the video" : "Uploaded image"}{technique.coverMediaId === image.id ? " · library still" : ""}</p>
              {technique.coverMediaId === image.id ? null : <form action={async () => { "use server"; await setCoverAction(technique.id, image.id); }}><button className="btn btn-small" type="submit">Use as cover</button></form>}
              <form action={async () => { "use server"; await deleteImageAction(image.id); }}><button className="btn btn-ghost btn-small" type="submit">Remove</button></form>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
