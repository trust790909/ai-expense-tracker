import "server-only";

// Temporary shared-book invitation code, checked exclusively by the server.
export function validRegistrationCode(code: string) { return code === "love"; }
