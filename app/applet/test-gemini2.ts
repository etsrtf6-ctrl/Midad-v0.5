async function run() {
  try {
    const res = await fetch("http://localhost:3000/api/gemini/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "A cute cat", model: "imagen-3.0-generate-002" })
    });
    console.log("Status:", res.status);
    const contentType = res.headers.get("content-type");
    console.log("Content-Type:", contentType);
    if (contentType && contentType.includes("image/")) {
       console.log("Received image blob correctly");
       return;
    }
    console.log("Text:", (await res.text()).substring(0, 500));
  } catch(e) {
    console.error("Error:", e.message);
  }
}
run();
