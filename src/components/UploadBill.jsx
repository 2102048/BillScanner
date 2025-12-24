import { useState } from "react";


const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const GEMINI_API_URL = import.meta.env.VITE_GEMINI_API_URL;


const convertFileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '')); 
        reader.onerror = error => reject(error);
    });
};

function UploadBill({ setInitialData }) { 
    const [loading, setLoading] = useState(false);

    const scanBill = async (e) => {
        const file = e.target.files[0]; 
        
        if (!file) return;

        if (GEMINI_API_KEY.includes("YOUR") || !GEMINI_API_KEY) {
            alert("API Key Error: Please replace the placeholder key with your actual Gemini API key.");
            return;
        }

        setLoading(true);

        try {
            const base64Image = await convertFileToBase64(file);

            const responseSchema = {
                type: "object",
                properties: {
                    scannedItems: {
                        type: "array",
                        description: "List of individual items purchased.",
                        items: {
                            type: "object",
                            properties: {
                                name: { type: "string", description: "The name of the item." },
                                price: { type: "number", description: "The total price for this specific item (not unit price)." }
                            },
                            required: ["name", "price"]
                        }
                    },
                    detectedTax: {
                        type: "number",
                        description: "The total tax amount (sum of GST/VAT/TVA, etc.) found on the bill. If not found, use 0."
                    }
                },
                required: ["scannedItems", "detectedTax"]
            };

            const requestBody = {
                contents: [
                    { 
                        role: "user", 
                        parts: [
                            {
                                text: "Analyze this receipt image. Extract all individual item names and their total prices. Also, find the total tax amount. Output ONLY the data in the requested JSON format."
                            },
                            {
                                inlineData: {
                                    mimeType: file.type,
                                    data: base64Image,
                                }
                            }
                        ]
                    }
                ],
                generationConfig: { 
                    responseMimeType: "application/json",
                    responseSchema: responseSchema,
                }
            };

            const res = await fetch(GEMINI_API_URL, {
                method: "POST",
                headers: {
                    "x-goog-api-key": GEMINI_API_KEY,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(requestBody),
            });

            if (!res.ok) {
                const errorData = await res.json();
                console.error("Gemini API Error Response:", errorData);
                throw new Error(`Gemini API HTTP Error! Status: ${res.status}. Error: ${errorData.error?.message || 'Unknown API error'}`);
            }

            const data = await res.json();
            
            if (!data.candidates || data.candidates.length === 0 || !data.candidates[0].content.parts[0].text) {
                alert("The Gemini API returned no content. Check API key, model access, or safety settings.");
                return;
            }

            const jsonText = data.candidates[0].content.parts[0].text.trim();
            let parsedResult;
            try {
                const cleanedJsonText = jsonText.replace(/^```json\s*|```\s*$/g, '').trim();
                parsedResult = JSON.parse(cleanedJsonText);
            } catch (e) {
                console.error("Failed to parse JSON from model output:", jsonText);
                throw new Error("Model returned invalid JSON format. Check API response text in console.");
            }

            const { scannedItems, detectedTax } = parsedResult;

            const finalTax = typeof detectedTax === 'number' ? detectedTax : 0; 

            if (scannedItems && Array.isArray(scannedItems)) {
                setInitialData({ scannedItems, detectedTax: finalTax });
            } else {
                alert("Vision API scan succeeded, but no items were extracted. Please enter them manually.");
                setInitialData({ scannedItems: [], detectedTax: finalTax });
            }

        } catch (error) {
            console.error("Vision API Scan Error:", error);
            alert(`An error occurred during the bill scan. Details: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-white p-4 rounded mb-4 shadow border-2 border-dashed border-gray-300">
            <h2 className="font-semibold mb-2 text-xl text-center">📸 Upload or Scan your bill </h2>
            
           

            <label className="block w-full text-center bg-blue-700 hover:bg-blue-800 text-white font-bold py-3 px-4 rounded cursor-pointer transition duration-200">
                {loading ? "Scanning bill with gemini..." : "Choose File or Take Photo"}
                <input 
                    type="file" 
                    accept="image/*" 
                    capture="environment" 
                    onChange={scanBill} 
                    className="hidden" 
                    disabled={loading}
                />
            </label>

            {loading && <p className="text-center text-sm mt-2 text-blue-600">This may take a few seconds...</p>}
        </div>
    );
}

export default UploadBill;