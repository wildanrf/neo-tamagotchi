// Windows tidak bisa mengirim SIGINT ke proses anak, jadi test memicunya lewat IPC.
process.on("message", (m) => { if (m === "SIGINT") process.emit("SIGINT"); });
process.channel?.unref();
