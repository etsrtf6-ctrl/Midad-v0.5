const fs = require('fs');
const code = fs.readFileSync('src/components/SettingsPanel.tsx', 'utf8');

const correctText = `              {filteredVoices.length === 0 ? (
                <option value="" disabled>لا يوجد نتائج تطابق بحثك</option>
              ) : (
                filteredVoices.map(v => (
                  <option key={v.id} value={v.id} title={v.desc}>{v.name} ({v.desc})</option>
                ))
              )}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-bold text-amber-800 dark:text-amber-300 mr-1">مفتاح API</label>
            {provider === 'gemini' ? (
              <div className="p-4 text-sm rounded-2xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-center font-bold">
                ✓ التطبيق يستخدم مفتاح Gemini المدمج بنجاح
              </div>
            ) : (
              <>
                <input
                  type="password"
                  placeholder={\`أدخل مفتاح \${AI_PROVIDERS[provider].name}\`}
                  value={apiKeyInput}
                  onChange={(e) => onApiKeyChange(e.target.value)}
                  className="p-4 text-base rounded-2xl border border-amber-200 dark:border-amber-800 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition-all bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 shadow-sm placeholder:text-amber-900/30 dark:placeholder:text-amber-100/30"
                  dir="ltr"
                />
                <p className="text-[11px] text-amber-600 dark:text-amber-400/70 mt-1 mr-2 flex items-center gap-1">
                  احصل على المفتاح مجاناً من ← 
                  <a 
                    href={
                      provider === 'groq' ? 'https://console.groq.com/keys' : 
                      provider === 'deepseek' ? 'https://platform.deepseek.com/api_keys' : 
                      provider === 'openrouter' ? 'https://openrouter.ai/keys' : 
                      provider === 'mistral' ? 'https://console.mistral.ai' : 
                      provider === 'routeway' ? 'https://routeway.ai' : 
                      'https://huggingface.co/settings/tokens'
                    } 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="underline font-bold hover:text-amber-900 dark:hover:text-amber-100 ml-1"
                  >
                    {AI_PROVIDERS[provider].name}
                  </a>
                </p>
              </>
            )}
          </div>`;

const targetRegex = /\{filteredVoices\.length ===[\s\S]*?<\/a>\s*<\/p>\s*<\/div>/;

const newCode = code.replace(targetRegex, correctText);
fs.writeFileSync('src/components/SettingsPanel.tsx', newCode);
