// The publication of this profile, but only when it was just read. An older
// answer says nothing about what is online now.
export const readPublication = (resolution, profileAddress) => !resolution?.busy && resolution?.status === 'RESOLVED'
  && resolution.document?.profile.address === profileAddress ? resolution.document : null;
