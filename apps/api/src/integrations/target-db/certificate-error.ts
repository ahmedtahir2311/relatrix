const CERTIFICATE_ERRORS = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED',
]);

/** Says what to do when the server's certificate was refused; other errors pass through. */
export function explainCertificateError(err: unknown): Error {
  const error = err as Error & { code?: string };
  const refused =
    CERTIFICATE_ERRORS.has(error?.code ?? '') ||
    // mysql2 replaces the code of every TLS failure with its own
    (error?.code === 'HANDSHAKE_SSL_ERROR' && /certificate|altnames/i.test(error.message));
  if (!refused) return error;
  return new Error(
    `The server's certificate could not be verified (${error.message}). If you trust this server, turn on “Accept self-signed certificates” for this connection.`,
  );
}
