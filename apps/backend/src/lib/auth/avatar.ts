/** The only hosts a person's avatar may be loaded from: the sign-in provider's picture host. Shared by the write check and the page's `img-src`. */
export const AVATAR_HOSTS: readonly string[] = ["lh3.googleusercontent.com"];

/** True for no avatar, or an HTTPS address on an allowed host with no credentials in it. */
export function avatarAllowed(image: string | null | undefined): boolean {
  if (image === null || image === undefined || image === "") return true;
  try {
    const url = new URL(image);
    return (
      url.protocol === "https:" &&
      url.username === "" &&
      url.password === "" &&
      AVATAR_HOSTS.includes(url.hostname)
    );
  } catch {
    return false;
  }
}
