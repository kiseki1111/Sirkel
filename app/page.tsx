'use client';

import { useState, FormEvent } from 'react';

interface ChatMessage {
  id: string;
  sender_type: 'user' | 'assistant';
  message_text: string;
}

export default function ChatPage() {
  const [chat_messages, set_chat_messages] = useState<ChatMessage[]>([]);
  const [input_prompt, set_input_prompt] = useState<string>('');
  const [is_loading, set_is_loading] = useState<boolean>(false);

  // Mengirim prompt dan mengelola perubahan status visual pesan
  async function handle_submit_prompt(event: FormEvent) {
    event.preventDefault();

    if (!input_prompt.trim() || is_loading) return;

    const user_id = Date.now().toString();
    const assistant_id = (Date.now() + 1).toString();

    const user_message: ChatMessage = {
      id: user_id,
      sender_type: 'user',
      message_text: input_prompt,
    };

    const assistant_message: ChatMessage = {
      id: assistant_id,
      sender_type: 'assistant',
      message_text: '',
    };

    // Praktik Industri: Memasukkan kedua objek sekaligus ke dalam satu larik untuk menghindari celah penundaan pembaruan status React
    set_chat_messages((prev) => [...prev, user_message, assistant_message]);
    set_input_prompt('');
    set_is_loading(true);

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_prompt: user_message.message_text }),
      });

      if (!response.ok) throw new Error('Koneksi peladen terputus.');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder('utf-8');

      if (!reader) throw new Error('Pembaca aliran biner gagal.');

      let accumulated_text = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter((line) => line.trim() !== '');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const raw_json = line.replace('data: ', '');
            try {
              const parsed_data = JSON.parse(raw_json);
              const token = parsed_data.text || '';
              accumulated_text += token;

              // Komentar Mendetail: Memperbarui teks asisten secara berulang dengan menyalin status larik lama untuk menjaga imutabilitas data dan memicu render ulang komponen visual secara real-time
              set_chat_messages((prev_messages) =>
                prev_messages.map((msg) =>
                  msg.id === assistant_id
                    ? { ...msg, message_text: accumulated_text }
                    : msg
                )
              );
            } catch {
              // Mengabaikan baris fragmen biner yang belum selesai sempurna
            }
          }
        }
      }
    } catch (error) {
      set_chat_messages((prev_messages) =>
        prev_messages.map((msg) =>
          msg.id === assistant_id
            ? { ...msg, message_text: 'Maaf, sistem sedang mengalami gangguan koneksi jaringan.' }
            : msg
        )
      );
    } finally {
      set_is_loading(false);
    }
  }

  return (
    <main className="flex flex-col items-center justify-between min-h-screen bg-neutral-900 text-neutral-100 p-4">
      <header className="w-full max-w-2xl py-4 border-b border-neutral-800">
        <h1 className="text-xl font-bold tracking-tight">Ruang Obrolan Sirkel</h1>
      </header>

      <section className="flex-1 w-full max-w-2xl my-4 overflow-y-auto space-y-4 pr-2">
        {chat_messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender_type === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[75%] rounded-lg px-4 py-2 text-sm ${
                msg.sender_type === 'user'
                  ? 'bg-blue-600 text-white rounded-br-none'
                  : 'bg-neutral-800 text-neutral-200 rounded-bl-none'
              }`}
            >
              {msg.message_text || (
                <span className="animate-pulse text-neutral-400">Sedang memikirkan jawaban...</span>
              )}
            </div>
          </div>
        ))}
      </section>

      <footer className="w-full max-w-2xl py-2">
        <form onSubmit={handle_submit_prompt} className="flex gap-2">
          <input
            type="text"
            value={input_prompt}
            onChange={(e) => set_input_prompt(e.target.value)}
            placeholder="Ketik pesan Anda di sini..."
            disabled={is_loading}
            className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50 text-neutral-100"
          />
          <button
            type="submit"
            disabled={is_loading || !input_prompt.trim()}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-neutral-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            Kirim
          </button>
        </form>
      </footer>
    </main>
  );
}