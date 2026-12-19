/// Los ids de las fotos de cada postal en Drive (carpeta «Fotos de producto»),
/// en el orden de la ficha: 1 Portada, 2 Frente y reverso, 3 Medidas, 4 Escritorio,
/// 5 Repisa, 6 Regalo. Ver lapalmeraviajera-fotos.ts y importDrivePhotos.
export const POSTAL_PHOTOS: Record<string, string[]> = {
  A1: ["1ALuopcaQ1avC_tFUT8-IDbGyb6_zGyvb", "1X9F2gyJInL3cNfryjd07DmAO4WPyUEwe", "1RrS1UIjF-qYYHvjK2xyn4-6IATNshGAI", "1755MIsOflXtUpa4oU2don_Z7KI79HlVC", "1k3xB2L7L2g8SQWRaH0y16G-Kuue4uTCh", "1IVV0r04tve6_Otw6PcBTQPnIr_mgJ2fr"],
  A2: ["1RTOAMTPNEnvIIBAecDnysQsnemAiLAJ9", "17Gy_5jylAWt0-Y0DLc47RW1-bWjbZ_iB", "1koQujGC3DzeBsHQdOQCpue0oMJuDqYWR", "1AEpJeFD_BOzMegK5IExw5_5SpigsJYlW", "17c4XwN_bkQ2e8hKR_FagS5m3Rs5rYtaN", "12lWLjTn7eZmfXp2qF5ierAE7BPOoNtGE"],
  A3: ["1q2tjNNY_pyEABLQrE3I9BFvtXt_KzeiD", "1wE84ZCxuI-_YBr5uDzu_53cKyWfxrkDH", "15gBnROlzcGnwbyKPrlLgmHkKQX7CPOva", "13HWlstHE7_KoSl0Tw9S7NOQa22OLO7Ay", "1yGfr4A9gmtp8FOrtfQY9Bd6uqQ26EqN_", "1bFAFBwT1p4fEAtZIJKzHAEr8-xRuly8I"],
  A4: ["1gQpfmG06i7gwJjCJpD9oRsvnAUydYTVG", "1MsiJS4rQxA3Grop0W7qNIhIlZ6yDu1dp", "1VgR_YI5VNUShgpvxQUryZw-k6sF1W8E1", "1uRmnGxFUbKCYQe0pwq6jKXWpD46cDPjC", "1ShUIUE6owyvDHefxjas65HtGJfvpOHzr", "1lwKJJvef_PrcmfuwA7g_Ppx7Vy7bVSDQ"],
  A5: ["16coiRt3s91btuMQGwXZGkkLw1kDX1xN0", "1bovPHhl5M2wsxWAzYiwOyL43dE36CgDj", "1t4-XTaxrmmjFLhN-t9My71ejBbcrsEj7", "1-0jQbdkN66ZKFgW1MtB9cjgxYnfY-U35", "1tIs6CONuu1j14HllvSIpm5_Q9BNTbGp8", "1iSuvldaQ6GdGnele3D39gENwk4J8RzOe"],
  A6: ["1GMDDiGVPOpQzyji21-S28U0GomGtykWw", "1mPAltM40o7QuOEaDoTbQhUjs9wtwBwAx", "1ej9CDlz8qzmuEvCcFF2M7sep3cSv5qKF", "19OX601L3iThL5SeZom4-ZmaPP9z9D9rp", "1u1M3FGGU4b094PVxU3foojzUwkK2uCmj", "1C-V14J79LAxK5pMjR6Uf2tK_YcdD__Kk"],
  B1: ["1iSlcnwSQ2U4YkyGf-mcdMd6_AH_8tREg", "1wc5uMTEbbsJsYFpMdvMDQXsrolA2R6JX", "1vIdVHJK__sZYXkLRKe7BQ3H_0OhIdFZq", "1zAvYrL1H5KbTSih9KlBrjKR5n_Rm7efU", "12aOIPFNHsrgnwp9MW-60cL-EofPKUf9x", "173-BmHjkWx6kNAoM6nrka8GrdTFTtdaK"],
  B2: ["1cjJSL0TusKubJgcOOPTCw1GwqRQkN-87", "1VV21Ie8XR8Fh_nq3pg-CifkUFHk_wEDE", "1PTdJl6g36gbMr14oe9g8V5wqLcuwQy3v", "1bJz_r8EyADe-BxyrHP7IPD85H5oCNApZ", "1ywQroF-L83MpA-RQrD9Qw9KVC-h021LX", "1a_Y89zvm9GJ3wbVlwpG0eqOgbbFXQ1b1"],
  B3: ["1wdwF0U4vum1JXf8q02Fdas4h7BZmUvIJ", "1gAEGmSWkxEmalBbWTeSolTG8VelQihSB", "18o2KLNzTippIvDaUAC-FYydG_Bp2qDcY", "1JEh2x2V6P1PcilQGKh1Pmm8pmKdA2C8e", "1t40gx4rRJyF8Moeec_QhyZ8J0Jusflm2", "1FaIzOXOJnaQ9RHEqa5Lfv40oEgG6s_93"],
  B4: ["1UTXLusF5j97UI9LOQuY4nDB1FmJ4KzqW", "1mu9W6LL-haCMW935OrXW-SgUfmU7sPBW", "1BX0bi5VBW5FiZD5ohnTVXVXmU3s9Yviw", "1dotwvoyCXDBJpKDPflcU38sZFsisONGY", "19iFVQhZSp208XhAY6IPeMe_C2hDEJMGZ", "1aW4siAtm5noiYAXJUUwxJuP7UFRJwGbC"],
  B5: ["1C5gztM-dZuNfzdsePtoxcs3MayFK6Hxo", "19lb46tynfnItAaGDofkc96RdwBat2r8o", "1ksCB2XbJv1yrWFkkhHxvMsabCiRbRLdP", "1TNYrY2qMvUC5pw52AAplb47xV94AnsOw", "1nA3nzSD-2BsOLFSbqqky3DyTAigiWFPp", "1SYcZ279qxT3iBOFG-2n5zwMVJ-3Iq2YA"],
  B6: ["1_XZdUEXdK0YdyF3Q4XrLpmJGusAi-4yx", "114NjgwxnC4Dq5QnKIImE-kIuZ-yhmImM", "1Am13KWjqQz_2P0Y3FZj5y_JYhqhCqq5P", "1f2e2NYWjjn3SYMDe4A44DFti3lsiLqXX", "1l5vJVfRLcof-LKTDryIelHrQGIJIPYdJ", "1UtjDCdTZ9qg8UVJueffXoWoHt3c3mNe1"],
  C1: ["17feB_6ioTTdGaQdUcipTf2bbrpUTAUFz", "1VDl_p6Lwei6kWNSisgMX1sUywnYDXT4m", "15OuCgnvQIuepSOVdQHnR7SaGLoAJe4sc", "1r1yShqibZBjwHzaNQ_lFF6NKVNYTkjZ_", "1RMWn6u9KKKIK-SD09SqwyaUcD-m87pDV", "1b1iXdrUhO6DPo8kTL629IO2_hRrcsB4c"],
  C2: ["1Aa_pzirjAueYuJ198uLoaej3LcUtOLHL", "17P3Im91A6A8FnQLPuNJt05H0Alau9_-c", "1Gn2YX-pr48Ztv7C8wYjPOJqKo97rb0q1", "1N8Eu4xoIcWdjN75Gu3VyIFeCQAa-J5C0", "1tMeqK9R-PLbAKgxQpnaRrPtSiEWxhYLq", "10_bSBYnPuZ_oKpTkUL9xiK6CoQ5hIoN0"],
  C3: ["1Hynd_1SyIT8f4WgqXGTNZLxD-AMuTWhO", "1KmUdWW3FmPAP5sWyVYct9G4E102kb5ee", "1-TZI52tzEVgYMhq7SjxzlSAD7X6IsquS", "1a7nWmdFT9CBJsW7c6gFvLqfE_CgindOT", "1s6ctqJlZ7jo5G2CkaGQ7WUMBBU5iAIPs", "1-4hzdQlmAf4UYe2Kj-dapZtzDZOgwNit"],
  C4: ["1FqlEZHSU8n0COtUzNAr2GJUWbuF4L_I5", "18UbLYekKpZCwhulzw7GmWb7Arz0eVQUO", "1x1p8v9T_BCgjZaqhzS4p8NP3CrV3SlWI", "1fu1KEmktzpnD2Uo40RqPlLDuO374HaR0", "1CQ8HCPO8-SCATbRxIeYOh-8n5zyyU8xF", "1IUoRCcw8dvp3L5vuepwWwEjEqj-Fq9qr"],
  C5: ["1DjqCqvios8o9KsLK8QuDpwOincRNJ1A8", "1STuL2QEGLZd5mbwG1qBdeS1jgoTPRp5x", "1hNh1UHafWDVP4cfvSJjXPNq5CP6SRw6G", "1H2sI6KZ1xAXa1LDpNg9JkjJtPRrXK6iQ", "1h7-fsUo6zz2LL9qik9PQPKldhEG783ML", "1LL-G45705MFriONglIip5KdiT29F887e"],
  C6: ["1Xmv0ZkqlLyJUoDFy8BHNJNbGP20bC1S_", "1JMN4CbBImc0tQsNwREIVYhNDIahuqpd2", "1ebgv2EGKBqcKLcBNlIcPIHxiQBGKuUd3", "1WUAG-WXnewNAQe4OQoW5m-F8ZbpHCp_P", "1bPCI91cfmEjgTmf-yBV5Ka1eIj_oZ509", "1XhcZwVDgJveYzUc523MUVcJvnM_3TXg-"],
};

/// La «pared de postales» de la colección 1 (se usa como imagen de la colección y del kit).
export const COLLECTION_WALL_PHOTO = "1U-khilNnwJNZ67ern_hez5_vC7PjIGue";

/// Logo (palmera con círculo), de la carpeta «Marca - logo y reverso»; sirve también de ícono de la pestaña.
export const LOGO_PHOTO = "1VD8R2GukGtdcWHqKvu418pdZNGwEZiu1";

/// Carpetas de Drive que hay que compartir «con el link» para que Marcolini descargue las fotos.
export const PHOTO_FOLDERS = ["1B8Vju1WW1ZkH3poOotR3cnT8s1hU4ELY", "1j1NrkKyoly8oX94j2NTJJvwHss-v8iJv"];

/// La dirección desde la que se baja una foto de Drive (la carpeta tiene que estar compartida por link).
/// (Una dirección completa, p. ej. de GitHub, se usa tal cual: así llegaron las fotos de la Colección 12.)
export const driveImageUrl = (id: string) => (id.startsWith("http") ? id : `https://drive.google.com/uc?export=download&id=${id}`);

/// Fotos de los kits y packs de la Colección 1, uno por estilo (pedido del
/// 2026-12-18). Cada listado lleva 11, en este orden: 1 portada, 2 qué
/// incluye, 3 frente y reverso, 4 escritorio (cuatro por listado), 5 la
/// pared de postales del estilo (sin marcos, a propósito) y 6 a 11 las seis
/// portadas individuales (SMC-X1 a SMC-X6). La clave es {PREFIJO}-{ESTILO}-{TIPO}.
const FOUR_PHOTOS: Record<string, string[]> = {
  "SMC-A-KIT": ["1XSzzGUbC5CjpjhajrPxjcGBQJfDf5mJK", "1KaIh38Yd6T5I_UW2TIrqvpkXs2pXyiPT", "1rb1YecWzpw2lnne_wH9rv5a1COKsOcXN", "1PyAoxnrZe79pIprGmZEtFfCTRFehPHnN"],
  "SMC-A-P36": ["1OUdfa4CksgcyLC9ZxzwWaWi2aRvMek1F", "1RH6Sh4R1gcOSTwgeyq7hpha4ffBc_hTe", "1H3WeIOcourLhVjfJPRE-ypmyAdIyiRBa", "1ZQI1iynsm6FaM1LUwygsdRJYbPJ5P293"],
  "SMC-A-P72": ["1QhXUw5L7OG0VmRGngO8ETCMzFNCk5Ti7", "1HelTcK63ov4GCCCAkcAlkPHu_EbVAk1P", "1iAeaO54LGxWveYit84D6U0nuSA72MNOx", "14mcbuxxYolNa1lSJjihFtdvUsJb07N7r"],
  "SMC-A-P144": ["1Sn9YkjnwaeymAVvzrJs_81SRH_0tHE85", "1RrGISmMp2eAfcreH1awepvdSkZ9m_Di2", "1BT6P66C-rIhgGl1VLMMo89BKOkwYHaSl", "1ThEmH4-2qqsu4yYsNRyrY4OyfQK9Ha_f"],
  "SMC-B-KIT": ["1SUu9jC_GtHxvxwecydqbvX4qEa5YEmB0", "1p_4idn48kyxypaCt4sPOed7va1tJyM5D", "1W_B5l2N2QT66eJkb_yJHrqJU9MPHbhbe", "1SIUkalVkfPeAa5szf6b5ASHZAON13tn1"],
  "SMC-B-P36": ["1nYEIlQosmbKyhGF5q06DnCOtK0PP_3le", "1pztKJ_86BjTnc0fV9uC7zYCAahD2rl-U", "1M6toC1jkL5rsOY30mtFbJrNilKcIg-1k", "1tyEaFVDkoFBtOmjJWKstVe0WV8OKe01I"],
  "SMC-B-P72": ["1nOy3h-cevRkyK1sd9MCm141SrAGvzq8k", "1c7IQr1KkIJfyIG5cpNWrunLsXFbR56vt", "113MrFr30zDpqC1hX0F8imfcqHOD6hCIo", "1V0U0yP3tgxMqEakvG0F-zimcHagen3Wi"],
  "SMC-B-P144": ["1cVWLnCpxvuCnZhjttkSyOIax4LatYgPt", "1ckfJiRavkkD1HDFhfxXvShXW1nlgtKDt", "1Eii69svc0q648pDJjECZidPg3-PciecU", "1ep_sFhJg1vxA_haHj4Uj4SkpNGJJl5Rr"],
  "SMC-C-KIT": ["1P8Esxd0q25AGPEx9FpEV_BM56-e3tngh", "1ZqmxuS2dOZN0KyJMzUYP7HvZcVU1itU5", "17C_fUgwsKX38pr8ziEYNAaBOUe66cbTn", "1CB2_VkI1mPfsgPqSHrZk816cTNs8ZB8K"],
  "SMC-C-P36": ["1DDeTnexUt3D8o8lyMsdnhmXRYCgapV58", "1SecD1g1duLWwVh9jGC489MfvSCIeqUuI", "15OuXn0Zh-pTqrhTh2q9ApS_jr88UXyUE", "1mo21mwSmlPncPK9Pui-TMaU5by1Rhq2N"],
  "SMC-C-P72": ["1AMflDhYdw0MVoC2We8hFvrNIPR6vqL85", "1aPHmxcsUIqbQjUaVLbm3FI27uqqdVIk1", "1Mbk75NDRZ7TfS8Ei9s55-GVigzt8psfN", "1cr5lsDQ7bibwh5G6zwT4bTUHBgA1H2ym"],
  "SMC-C-P144": ["16yu6J007nU7NEFt6V1mrwkz-cN4HapOW", "1zKROu3UWzycNKVB__Q9qsFEYyqTBHFwt", "1Ag9osh2sVyajxZNj9h70kVMaDJZQmIIk", "1T6OnfuZmDtGa33Mcady4exR6yaBCi-EA"],
};

/// La pared de postales y las 6 portadas individuales de cada estilo.
const STYLE_EXTRAS: Record<string, string[]> = {
  A: ["166Bf3_h80wAytLt2PM0imDwFDr_B34PR", "1Ecyrhp7zl_HLS-qbxEExTaR76Ze53inh", "1iisEIvh2tEBHkE-YoPsid3UVc4uhAfRs", "1D1fYG2E4aCED70pAHdF9AXJeyzqKBehP", "1zM9BRKjrS-5LeuMKbHQghlsL-BKgWv2-", "1_axC3LwS9m_kYikL4Z3eHL3j_l-ruzoT", "1F0uExWgpEINXI14_kxPZiSWiJ1WRItKO"],
  B: ["1-q6l-L8j1t_oLhbXNyMHqDeuTOpAftVD", "1wP1S9P9UK44b-JKfL6XfUHzFtmGbLEei", "1fG5rPnm_VuJQvyNVSzxbzOEi0zbtasAh", "1ysrzoTetB0hHAMfOspnBFa85-du59AY2", "1gNpu7orZpUKciKny1p9JSMHyEQSQK-mx", "1AQjjgnB1bINtqkq1HCmMGtlgMIkwSs1R", "1JWTxA9qkCStJ5tdZQo1d7aR5_apRVftD"],
  C: ["1mU6DBi5kBJWroz1cLdzAfXRufL5VO9g8", "1PFwndDd8IhmXWrX3W-w6W3Wj8tevXWeS", "12PweUvP9uncoSNroRtABD4sTHidG2s8E", "1F0gmQi5A2fcCJm2m86IQ6SVA_ZGeSAD-", "1zpqe4AIUa8QC560mQGfHoyKUFs16wSqs", "19PDlhUHTsIQ1vXcRAfno5BtPPIzDcKF4", "1u_wqZjW7eZw0mrY6c5hF7UD3mspCzl9n"],
};

export const LISTING_PHOTOS: Record<string, string[]> = Object.fromEntries(
  Object.entries(FOUR_PHOTOS).map(([key, four]) => [key, [...four, ...STYLE_EXTRAS[key.split("-")[1]]]]),
);

/// La pared de postales de la Colección 1 (óleo), imagen de la colección.
export const SMC_WALL_PHOTO = STYLE_EXTRAS.A[0];
