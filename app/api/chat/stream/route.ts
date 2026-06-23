    import { NextResponse } from 'next/server';

    // Menangani permintaan POST dan mengelola sistem pencadangan multi-model otomatis
    export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { user_prompt } = body;

        if (!user_prompt) {
        return NextResponse.json({ error: 'Prompt tidak boleh kosong' }, { status: 400 });
        }

        const api_key = process.env.OPENROUTER_API_KEY;
        if (!api_key) {
        return NextResponse.json({ error: 'Konfigurasi server tidak valid' }, { status: 500 });
        }

        // Praktik Industri: Menyusun hierarki model cadangan dari yang paling diinginkan hingga alternatif terakhir
        const candidate_models = [
        'poolside/laguna-m.1:free',
        'cohere/north-mini-code:free',
        'nvidia/nemotron-3-ultra-550b-a55b:free',
        'openrouter/owl-alpha',
        'poolside/laguna-xs.2:free',
        'openai/gpt-oss-120b:free'
        ];

        let response: Response | null = null;
        let chosen_model = '';

        for (const current_model of candidate_models) {
        try {
            // Penanganan Kesalahan Otomatis: Membuat pengontrol pembatalan untuk membatasi waktu tunggu agar tidak tertahan hingga 80 detik seperti sebelumnya
            const timeout_controller = new AbortController();
            const timeout_signal = setTimeout(() => timeout_controller.abort(), 5000); // Batas aman 5 detik

            const fetch_response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${api_key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: current_model,
                messages: [{ role: 'user', content: user_prompt }],
                stream: true,
            }),
            signal: timeout_controller.signal
            });

            clearTimeout(timeout_signal);

            if (fetch_response.ok) {
            response = fetch_response;
            chosen_model = current_model;
            break; // Keluar dari perulangan jika model berhasil merespons dengan aman
            }
        } catch (entry_error) {
            console.warn(`Jalur model ${current_model} bermasalah, beralih ke rencana cadangan.`);
        }
        }

        if (!response) {
        return NextResponse.json({ error: 'Seluruh klaster model cadangan sedang tidak tersedia.' }, { status: 503 });
        }

        console.log(`=== Sukses Terhubung Menggunakan Model: ${chosen_model} ===`);

        const reader = response.body?.getReader();
        const decoder = new TextDecoder('utf-8');

        const stream = new ReadableStream({
        async start(controller) {
            if (!reader) {
            controller.close();
            return;
            }

            try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n').filter(line => line.trim() !== '');

                for (const line of lines) {
                if (line === 'data: [DONE]') {
                    controller.close();
                    return;
                }

                if (line.startsWith('data: ')) {
                    const data_string = line.replace('data: ', '');
                    try {
                    const parsed_json = JSON.parse(data_string);
                    const token = parsed_json.choices[0]?.delta?.content || '';
                    controller.enqueue(`data: ${JSON.stringify({ text: token })}\n\n`);
                    } catch {
                    // Mengabaikan fragmen teks yang belum selesai terurai
                    }
                }
                }
            }
            } catch (error) {
            controller.error(error);
            } finally {
            controller.close();
            }
        },
        });

        return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
        },
        });

    } catch (error) {
        return NextResponse.json({ error: 'Gagal memproses aliran data peladen' }, { status: 500 });
    }
    }