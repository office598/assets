// Ein Web-Server ohne Netz: Anfragen der Oberfläche gehen direkt an den Server-Code.
const kodiere = (text) => new TextEncoder().encode(text);

// Der Server setzt eingehende Teile mit Buffer.concat zusammen.
globalThis.Buffer ??= {
  concat: (teile) => ({ toString: () => new TextDecoder().decode(teile[0] ?? new Uint8Array()) }),
};

const http = {
  createServer: (bearbeite) => ({
    async rufe(adresse, { method = "GET", headers = {}, body } = {}) {
      const teile = body ? [kodiere(body)] : [];
      const anfrage = {
        url: adresse,
        method,
        headers: { ...headers, host: "localhost" },
        socket: { remoteAddress: "127.0.0.1" },
        async *[Symbol.asyncIterator]() {
          yield* teile;
        },
      };
      return new Promise((fertig, fehler) => {
        let status = 200;
        const antwort = {
          writeHead(neuerStatus) {
            status = neuerStatus;
          },
          end(inhalt) {
            fertig(new Response(inhalt, { status }));
          },
        };
        Promise.resolve(bearbeite(anfrage, antwort)).catch(fehler);
      });
    },
  }),
};
export default http;
