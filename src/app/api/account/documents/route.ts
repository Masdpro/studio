import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/db';
import { verificationDocuments } from '@/db/schema';
import { DOCUMENT_CONTENT_TYPES, MAX_DOCUMENT_BYTES, detectDocumentExtension } from '@/lib/uploads';
import { deleteFile, saveFile } from '@/lib/storage';
import { DOCUMENT_LOCKED_MESSAGE, documentLocked, requiredDocumentsFor, resubmitRolesNeeding, type DocumentKind } from '@/lib/verification';

/** Vendors and agents upload their ID / business documents here (multipart: "file" + "kind"). */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const userId = session.user.id;
  const allowed = requiredDocumentsFor(userId);
  if (allowed.length === 0) return NextResponse.json({ error: 'Your account type does not need documents.' }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Send the file as multipart form data.' }, { status: 400 });
  }
  const file = form.get('file');
  const kind = String(form.get('kind') ?? '') as DocumentKind;
  if (!allowed.includes(kind)) return NextResponse.json({ error: 'That document type is not requested for your account.' }, { status: 400 });
  // Selfies come only from the live camera check (POST /api/account/liveness), never from a saved photo.
  if (kind === 'selfie') return NextResponse.json({ error: 'Take the live selfie check on the verification page instead of uploading a photo.' }, { status: 400 });
  if (documentLocked(userId, kind)) return NextResponse.json({ error: DOCUMENT_LOCKED_MESSAGE, code: 'locked' }, { status: 403 });
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file was provided.' }, { status: 400 });
  if (file.size > MAX_DOCUMENT_BYTES) return NextResponse.json({ error: 'File is too large. The limit is 5 MB.' }, { status: 413 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = detectDocumentExtension(buffer);
  if (!ext || (ext === 'pdf' && kind === 'store_photo')) {
    return NextResponse.json({ error: kind === 'store_photo' ? 'Upload a JPG, PNG or WebP photo.' : 'Upload a JPG, PNG, WebP image or a PDF.' }, { status: 415 });
  }

  const fileName = `${randomUUID()}.${ext}`;
  await saveFile('private', fileName, buffer, DOCUMENT_CONTENT_TYPES[ext]);

  // One file per document type: a new upload replaces the old one.
  const old = db.select().from(verificationDocuments).where(and(eq(verificationDocuments.userId, userId), eq(verificationDocuments.kind, kind))).all();
  db.delete(verificationDocuments).where(and(eq(verificationDocuments.userId, userId), eq(verificationDocuments.kind, kind))).run();
  for (const o of old) await deleteFile('private', o.fileName);

  const id = randomUUID();
  db.insert(verificationDocuments).values({ id, userId, kind, fileName, contentType: DOCUMENT_CONTENT_TYPES[ext], createdAt: new Date() }).run();

  // Uploading again after a rejection puts the role(s) that need this document back in the review queue.
  resubmitRolesNeeding(userId, kind);
  return NextResponse.json({ id }, { status: 201 });
}
