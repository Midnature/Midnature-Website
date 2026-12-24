/** The file's place inside one of our own buckets, or null when the address isn't there. */
export function bucketPath(url: string | null | undefined, bucket: string) {
  const at = `/storage/v1/object/public/${bucket}/`, i = url?.indexOf(at) ?? -1;
  const path = i > 0 ? url!.slice(i + at.length) : "";
  return /^\d{4}\/[\w-]+\.\w{3,4}$/.test(path) ? path : null;
}
