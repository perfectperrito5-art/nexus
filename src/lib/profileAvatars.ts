export const PROFILE_AVATARS = [
  { id: "student-male", label: "Male student", src: "/avatars/student-male.webp" },
  { id: "student-female", label: "Female student", src: "/avatars/student-female.webp" },
  { id: "lecturer", label: "Lecturer", src: "/avatars/lecturer.webp" },
  { id: "doctor", label: "Doctor", src: "/avatars/doctor.webp" },
  { id: "footballer", label: "Footballer", src: "/avatars/footballer.webp" },
  { id: "musician", label: "Musician", src: "/avatars/musician.webp" },
] as const;

export type ProfileAvatarId = (typeof PROFILE_AVATARS)[number]["id"];

export function isProfileAvatarId(value: unknown): value is ProfileAvatarId {
  return typeof value === "string" && PROFILE_AVATARS.some((avatar) => avatar.id === value);
}
