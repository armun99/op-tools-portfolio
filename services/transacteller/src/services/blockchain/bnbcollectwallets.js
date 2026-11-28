import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js' ;
import { getMonitoringAddresses } from '../database/addressRepository.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptedHashParam,
    encryptHugeTransferRow,
    isUsdtBscContract,
} from '../../utils/transactionCrypto.js';
import { formatTokenAmount, formatGasFeeInNative } from '../../utils/tokenAmount.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ETH_SCAN_API_KEY } from '../../config/etherscan.js';

const BNBapiKey = ETH_SCAN_API_KEY;
const BnbapiUrl = 'https://api.etherscan.io/v2/api';

// Get the directory path in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read token transfer limits from limits.json
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
//const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));

// Define your whitelist of BSC contract addresses in lowercase
const whitelistedContracts = [
    '0x2170ed0880ac9a755fd29b2688956bd959f933f8', // ETH
    '0x1af3f329e8be154074d8769d1ffa4ee058b1dbc3', // DAI
    '0xbf5140a22578168fd562dccf235e5d43a02ce9b1', // UNI
    '0xfb6115445bff7b52feb98650c87f44907e58f802', // AAVE
    '0xf8a0bf9cf54bb92f17374d9e9a321e6a111a51bd', // LINK
    '0x52ce071bd9b1c4b00a0b92d298c512478cad67e8', // COMP
    '0x88f1a5ae2a3bf98aeaf342d26b30a79438c9142e', // YFI
    '0x947950bcc74888a40ffa2593c5798f11fc9124c4', // SUSHI
    '0x5f0da599bb2ccfcf6fdfd7d81743b6020864350', // MKR
    '0x7083609fce4d1d8dc0c979aab8c869ea2c873402', // DOT
    '0x3ee2200efb3400fabb9aacf31297cbdd1d435d47', // ADA
    '0x1d2f0da169ceB9fc7b3144628dB156f3f6c60dbe', // XRP
    '0xba2ae424d960c26247dd6c32edc70b295c744c43', // DOGE
    '0x56b6fb708fc5732dec1afc8d8556423a2edccbd6', // EOS
    '0x16939ef78684453bfdfb47825f8a5f714f12623a', // XTZ
    '0x0eb3a705fc54725037cc9e008bdede697f62f335', // ATOM
    '0x8595f9da7b868b1822194faed312235e43007b49', // BTT
    '0xaeF0d72a118ce24feE3cD1d43d383897D05B4e99', // WIN
    '0x4338665cbb7b2485a8855a139b75d5e34ab0db94', // LTC
    '0x8ff795a6f4d97e7887c79beA79aba5cc76444adf', // BCH
    '0xad29abB318791D579433D831ed122aFeAf29dcfe', // FTM
    '0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82', // CAKE
    '0xcc42724c6683b7e57334c4e856f4c9965ed682bd', // POL
    '0x4b0f1812e5df2a09796481ff14017e6005508003', // TWT
    '0x1f9f6a696c6fd109cd3956f45dc709d2b3902163', // CELR
    '0x2859e4544c4bb03966803b044a93563bd2d0dd4d', // SHIB
    '0x8076c74c5e3f5852037f31ff0093eeb8c8add8d3', // SAFEMOON
    '0xd944f1d1e9d5f9bb90b62f9d45e447d989580782', // IOTA
    '0x3d6545b08693dae087e957cb1180ee38b9e3c25e', // ETC
    '0x0d8ce2a99bb6e3b7db580ed848240e4a0f9ae153', // FIL
    '0x1ba42e5193dfA8b03d15dd1b86a3113bbbef8eeb', // ZEC
    '0x43c934a845205f0b514417d757d7235b8f53f1b9', // XLM
    '0xf307910a4c7bbc79691fd374889b36d8531b08e3', // ANKR
    '0xbf7c81fff98bbe61b40ed186e4afd6ddd01337fe',  // EGLD
    // New contracts added
    '0xb86abcb37c3a4b64f74f59301aff131a1becc787', // ZIL
    '0x1ce0c2827e2ef14d5c4f29a091d735a204794041', // AVAX
    '0xe9e7cea3dedca5984780bafc599bd69add087d56', // BUSD
    '0x715d400f88c167884bbcc41c5fea407ed4d2f8a0', // AXS
    '0xac51066d7bec65dc4589368da368b212745d63e8', // ALICE
    '0x111111111117dc0aa78b770fa6a738034120c302', // 1INCH
    '0x2222227e22102fe3322098e4cbfe18cfebd57c95', // TLM
    '0xf21768ccbc73ea5b6fd3c687208a7c2def2d966e', // REEF
    '0xf3c7cecf8cbc3066f9a87b310cebe198d00479ac', // FEG
    '0xc748673057861a797275cd8a068abb95a902e8de', // BABYDOGE
    '0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c', // BTC
    '0x55d398326f99059ff775485246999027b3197955', // USDT
    '0x762539b45a1dccE3D36d080F74d1AED37844b878', // LINA
    '0xadBAF88B39D37Dc68775eD1541F1bf83A5A45feB', // COTI
    '0x2ed9a5c8c13b93955103b9a7c167b67ef4d568a3', // MASK
    '0x1fa4a73a3f0133f0025378af00236f3abdee5d63', // NEAR
    '0x9ac983826058b8a9c7aa1c9171441191232e8404', // SNX
    '0x101d82428437127bf1608f699cd651e6abf9766e', // BAT
    // checked till this point
    '0xfd7b3a77848f1c2d67e05e54d78d174a0c850335', // ONT
    '0x47bead2563dcbf3bf2c9407feA4dC236fabA485A', // SXP
    '0xcf6bb5389c92bdDA8a3747Ddb454cB7a64626C63', // XVS
    '0xa2b726b1145a4773f68593cf171187d8ebe4d495', // INJ
    '0xad6caeb32cd2c308980a548bd0bc5aa4306c6c18', // BAND
    '0xaec945e04baf28b135fa7c640f624f8d90f1c3a6', // C98
    '0xa7f552078dcC247C2684336020c03648500c6d9f', // EPS
    '0x8443f091997f06a61670b735ed92734f5628692f', // BEL
    '0xf9cec8d50f6c8ad3fb6dccec577e05aa32b224fe', // CHR
    '0xa8c2b8eec3d368c0253ad3dae65a5f2bbb89c929', // CTK
    '0x570a5d26f7765ecb712c0924e4de545b89fd43df', // SOL
    '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', // USDC
    '0x070a08beef8d36734dd67a491202ff35a6a16d97', // SLP
    '0x2aa69e8d25c045b659787bc1f03ce47a388db6e8', // KSM
    '0x5b6dcf557e2abe2323c48445e8cc948910d8c2c9', // MIR
    '0x67ee3cb086f8a16f34bee3ca72fad36f7db929e2', // DODO
    '0xfb5b838b6cfeedc2873ab27866079ac55363d37e', // FLOKI
    '0x80d5f92c2c8c682070c95495313ddb680b267320', // ASR
    '0x25e9d05365c867e59c1904e7463af9f312296f9e', // ATM
    '0xc40c9a843e1c6d01b7578284a9028854f6683b1b', // JUV
    '0x77d547256a2cd95f32f67ae0313e450ac200648d', // LAZIO
    '0xbc5609612b7c44bef426de600b5fd1379db2ecf1', // PSG
    '0x49f2145d6366099e13b10fbf80646c0f377ee7f6', // PORTO
    '0x9678e42cebeb63f23197d726b29b1cb20d0064e5', // IOTX
    '0x9c65ab58d8d978db963e63f2bfb7121627e3a739', // MDX
    '0xe02df9e3e622debdd69fb838bb799e3f168902c5', // BAKE
    '0x7e624fa0e1c4abfd309cc15719b7e2580887f570', // POLS
    '0xa069008a669e2af00a86673d9d584cfb524a42cc', // BNT
    '0x42981d0bfbaf196529376ee702f2a9eb9092fcb5', // SFM
    '0x0ef2e7602add1733bfdb17ac3094d0421b502ca3', // XEC
    '0x3203c9e46ca618c8c1ce5dc67e7e9d75f5da2377', // MBOX
    '0x5b1f874d0b0c5ee17a495cbB70ab8bf64107a3bd', // BNX
    '0x3019bf2a2ef8040c242c9a4c5c4bd4c81678b2a1', // GMT
    '0x352cb5e19b12fc216548a2677bd0fce83baE434b',  // BTTC
    '0xaf41054c1487b0e5e2b9250c0332ecbcE6ce9d71', // EPX
    '0x26433c8127d9b4e9b71eaa15111df99ea2eeb2f8', // MANA
    '0x6679eb24f59dfe111864aec72b443d1da666b360', // ARV
    '0xc762043e211571eb34f1ef377e5e8e76914962f9', // APE
    '0x2dff88a56767223a5529ea5960da7a3f5f766406', // ID
    '0x9840652dc04fb9db2c43853633f0f62be6f00f98', // CGPT
    '0x7f792db54b0e580cdc755178443f0430cf799aca', // VOLT
    '0x153c0c947177e631e3dfc594ba28750d3a921fb5', // GPT
    '0x44ec807ce2f4a6f2737a92e985f318d035883e47', // HFT
    '0xd9de2b1973e57dc9dba90c35d6cd940ae4a3cbe1', // MILO
    '0xf7de7e8a6bd59ed41a4b5fe50278b3b7f31384df', // RDNT
    '0x14778860e937f509e651192a90589de711fb88a9', // CYBER
    '0x12bb890508c125661e03b09ec06e404bc9289040', // RACA
    '0xbdeae1ca48894a1759a8374d63925f21f2ee2639', // EDU
    '0xbda011d7f8ec00f66c1923b049b94c67d148d8b2', // AI
    '0x88da9901b3a02fe24e498e1ed683d2310383e295', // BABYGROK
    '0xc27a719105a987b4c34116223cae8bd8f4b5def4', // ACE
    '0xe4cc45bb5dbda06dB6183e8bf016569f40497aa5', // GAL
    '0xfebe8c1ed424dbf688551d4e2267e7a53698f0aa', // VINU
    '0x62694d43ccb9b64e76e38385d15e325c7712a735', // WSM
    '0x6f769e65c14ebd1f68817f5f1dcdb61cfa2d6f7e', // ARPA
    '0x62d0a8458ed7719fdaf978fe5929c6d342b0bfce', // BEAMX
    '0x0409633a72d846fc5bbe2f98d88564d35987904d', // PHB
    '0x818835503f55283cd51a4399f595e295a9338753', // AGI
    '0x4507cef57c46789ef8d1a19ea45f4216bae2b528', // TOKEN
    '0x4d2d32d8652058bf98c772953e1df5c5c85d9f45', // DAO
    '0x4d3dc895a9edb234dfa3e303a196c009dc918f84', // ZBU
    '0x19ae49b9f38dd836317363839a5f6bfbfa7e319a', // STCHAIN
    '0x551897f8203bd131b350601d3ac0679ba0fc0136', // NFP
    '0xfceb31a79f71ac9cbdcf853519c1b12d379edc46', // LISTA
    '0x6894cde390a3f51155ea41ed24a33a4827d3063d', // CAT
    '0xc5f0f7b66764f6ec8c8dff7ba683102295e16409', // FDUSD
    '0x7ddee176f665cd201f93eede625770e2fd911990', // GALA
    '0x7324c7c0d95cebc73eea7e85cbaac0dbdf88a05b', // XCN
    '0x6e88056e8376ae7709496ba64d37fa2f8015ce3e', // DEXE
    '0xf8f173e20e15f3b6cb686fb64724d370689de083', // HEI
    '0x09e889bb4d5b474f561db0491c38702f367a4e4d', // CLV
    // --- added from networks_contracts CSV (BSC) 2026-10-14 ---
    '0x4b948d64de1f71fcd12fb586f4c776421a35b3ee', // 0G
    '0x2d060ef4d6bf7f9e5edde373ab735513c0e4f944', // AITECH
    '0x2c3a8ee94ddd97244a93bc48298f97d2c412f7db', // AKE
    '0x6cfffa5bfd4277a04d83307feedfe2d18d944dd2', // ALEO
    '0xcce5f304fd043d6a4e8ccb5376a4a4fb583b98d5', // ALLO
    '0x5d3a12c42e5372b2cc3264ab3cdcf660a1555238', // ARIA
    '0x000ae314e2a2172a039b26378814c252734f556a', // ASTER
    '0x9be61a38725b265bc3eb7bfdf17afdfc9d26c130', // AT
    '0xd9483ea7214fcfd89b4fb8f513b544920e315a52', // AVA
    '0x9bdc8b470dbf89dbcb123587c6f5e49cca3463be', // AXTIB
    '0x6bdcce4a559076e37755a78ce0c06214e59e4444', // B
    '0x3d4f0513e8a29669b960f9dbca61861548a9a760', // BANANAS31
    '0x3aee7602b612de36088f3ffed8c8f10e86ebf2bf', // BANK
    '0xd23a186a78c0b3b805505e5f8ea4083295ef9f3a', // BARD
    '0x0f0df6cb17ee5e883eddfef9153fc6036bdb4e37', // BAS
    '0xe0620abea429a66ba69d9a0cde9ab93dc15bb9c4', // BB
    '0xcf3232b85b43bca90e51d38cc06cc8bb8c8a3e36', // BEAT
    '0xdf24f8c21cb404b3031a450d8e049d6e39fc1fa5', // BILL
    '0x7c8217517ed4711fe2deccdfeffe8d906b9ae11f', // BLESS
    '0x086f405146ce90135750bbec9a063a8b20a8bffb', // BREV
    '0x6d5ad1592ed9d6d1df9b93c793ab759573ed6714', // BROCCOLI
    '0x595deaad1eb5476ff1e649fdb7efc36f1e4679cc', // BSB
    '0xe81c6bb0266cd68b4f17278531dd03ea1f12da4e', // CBRSB
    '0x045c4324039da91c52c55df5d785385aab073dcf', // CFX
    '0x0df0587216a4a1bb7d5082fdc491d93d2dd4b413', // CHEEMS
    '0x2f8a339b5889ffac4c5a956787cda593b3c36867', // CMC20
    '0x0a8d6c86e1bce73fe4d0bd531e1a567306836ea5', // COAI
    '0xc03fbf20a586fa89c2a5f6f941458e1fbc40c661', // COMBO
    '0xc0041ef357b183448b235a8ea73ce4e4ec8c265f', // COOKIE
    '0x6bf62ca91e397b5a7d1d6bce97d9092065d7a510', // CROSS
    '0x33e7317e17838fee56b10fe8d0b9ca6ca3090c95', // CRWVB
    '0xd3113a0ad20a46f6a662c63fe8e637f7713e59c7', // CVXON
    '0x0c69199c1562233640e0db5ce2c399a88eb507c7', // CYS
    '0x10d4183389e99233db3cc981c43443ebd28ebd5e', // DGAI
    '0x93862d63fd9fd488b1328e9b47717d75e994a84b', // DRAMB
    '0x9d1a7a3191102e9f900faa10540837ba84dcbae7', // EURI
    '0xd55c9fb62e176a8eb6968f32958fefdd0962727e', // FHE
    '0xff7f8f301f7a706e3cfd3d2275f5dc0b9ee8009b', // FOLKS
    '0x5b73a93b4e5e4f1fd27d8b3f8c97d69908b5e284', // FORM
    '0x1f12b85aac097e43aa1555b2881e98a51090e9a6', // GENIUS
    '0x20d6015660b3fe52e6690a889b5c51f69902ce0e', // GIGGLE
    '0x740e075cbbea22a082b9d6679e65e82767875b6a', // GLWB
    '0x9a4a67721573f2c9209dfff972c52be4e3f6642e', // GPS
    '0x5ffd0eadc186af9512542d0d5e5eafc65d5afc5b', // HEMI
    '0x1a5d7e4c3a7f940b240b7357a4bfed30d17f9497', // HOLO
    '0x4bfaa776991e85e5f8b1255461cbbd216cfc714f', // HOME
    '0xc9d23ed2adb0f551369946bd377f8644ce1ca5c4', // HYPER
    '0xea37a8de1de2d9d10772eeb569e28bfa5cb17707', // JCT
    '0x9ecaf80c1303cca8791afbc0ad405c8a35e8d9f1', // KERNEL
    '0xeec6574eabba52bac3f0277f2cd5ac7e67197886', // KII
    '0x7ec43cf65f1663f820427c62a5780b8f2e25593a', // LAB
    '0x64748bea17b6d19e242adf20425de2440c656142', // LITEB
    '0x5f0da599bb2cccfcf6fdfd7d81743b6020864350', // MKR
    '0x5c85d6c6825ab4032337f11ee92a72df936b46f6', // MUBARAK
    '0xe256bc2a4f5297f8ba6f043f180a46300ecbcbb1', // NBISB
    '0x7048f5227b032326cc8dbc53cf3fddd947a2c757', // NFLXON
    '0xf2b51cc1850fed939658317a22d73d3482767591', // NXPC
    '0x3f160760535eb715d5809a26cf55408a2d9844c1', // OL
    '0x7977bf3e7e0c954d12cdca3e013adaf57e0b06e0', // OPN
    '0x4684d9887fc1c71cba7bab8e88835cec217eb598', // ORCLB
    '0x59264f02d301281f3393e1385c0aefd446eb0f00', // PARTI
    '0x9351abd19f42101dd36025e495b98e910b255d78', // PLTRON
    '0x5f7a56e877b9130608bf8be962621011182fefe1', // QCOMB
    '0xd721c192d612db77621df57a9fab38418033c02e', // QNTB
    '0x9d0d41df4ca809dc16a9bff646d3c6cbc4ebc707', // RZR
    '0x94d7754541b829a87321d56121bc544167ac490d', // SBUXON
    '0xd41fdb03ba84762dd66a0af1a6c8540ff1ba5dfb', // SFP
    '0x868fced65edbf0056c4163515dd840e9f287a4c3', // SIGN
    '0x997a58129890bbda032231a52ed1ddc845fc18e1', // SIREN
    '0xca750ef65f295bbecd685abf54e82caf297bdb61', // SKHYB
    '0x92aa03137385f18539301349dcfc9ebc923ffb10', // SKYAI
    '0xbe1fced7047fdce935f45700727845df2c76877a', // SMHB
    '0xabe8e5cabe24cb36df9540088fd7ce1175b9bc52', // SOLV
    '0xaff2e841851700d1fc101995ee6b81ae21bb87d7', // SPK
    '0x8dedf84656fa932157e27c060d8613824e7979e3', // STBL
    '0xe747e54783ba3f77a8e5251a3cba19ebe9c0e197', // TAKE
    '0xf4c8e32eadec4bfe97e0f595add0f4450a863a11', // THE
    '0xcaae2a2f939f51d97cdfa9a86e79e3f085b799f3', // TUT
    '0x3e5d4f8aee0d9b3082d5f6da5d6e225d17ba9ea0', // UAI
    '0x40b8129b786d766267a7a118cf8c07e31cdb6fde', // UB
    '0x8d0d000ee44948fc98c9b98a4fa4921476f08b0d', // USD1
    '0xf486ad071f3bee968384d2e39e2d8af0fcf6fd46', // VELO
    '0xebe29695f8047c13d36e7a790ca8c1b239ffad1c', // WDCB
    '0xfb93ee8152dd0a0e6f4b49c66c06d800cf1db72d', // YB
    '0xfab99fcf605fd8f4593edb70a43ba56542777777', // ZBT
    '0x8c907e0a72c3d55627e853f4ec6a96b0c8771145', // ZIG
    '0x15247e6e23d3923a853ccf15940a20ccdf16e94a', // ZKC
    '0xd89b7dd376e671c124352267516bef1c2cc231a3', // ZKP
];

// Fetch token transfer limits from ${TRANSFER_LIMITS_TABLE} table
async function fetchTokenTransferLimits() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`, (err, results) => {
            if (err) {
                reject(err);
            } else {
                const limits = {};
                results.forEach(row => {
                    // Clean up the symbol by removing quotes and special characters
                    const cleanSymbol = row.symbol
                        .replace(/['"“”]/g, '') // Remove single/double quotes and special quotes
                        .replace(/\s+/g, '') // Remove spaces
                        .trim(); // Trim any extra whitespace
                    limits[cleanSymbol] = row.limit_value;
                });
                resolve(limits);
            }
        });
    });
}

async function GetBnbTransactions(address, tokenTransferLimits) {
    const params = {
        chainid: 56,
        module: 'account',
        action: 'tokentx',
        address: address,  
        page: 1,
        offset: 14,
        startblock: 0,
        endblock: 999999999,
        sort: 'desc',
        apikey: BNBapiKey
    };
    

    try {
        const response = await axios.get(BnbapiUrl, { params });
        
        // Check if the response is successful and has the expected structure
        if (!response.data || response.data.status !== '1') {
            console.error('API Error for address', address, ':', response.data?.message || 'Unknown error');
            return;
        }
        
        const transactions = response.data.result;
        
        // Check if transactions is actually an array
        if (!Array.isArray(transactions)) {
            console.error('Transactions is not an array for address', address, '. Got:', typeof transactions, transactions);
            return;
        }
        
        if (transactions.length === 0) {
            // console.log('No transactions found for address:', address);
            return;
        }
        
        transactions.forEach(transaction => {
            saveTransaction(transaction, address, tokenTransferLimits);
        });
    } catch (error) {
        console.error('Error fetching transactions for address', address, ':', error.message);
        if (error.response) {
            console.error('Response status:', error.response.status);
            console.error('Response data:', error.response.data);
        }
    }
}

function saveTransaction(transaction, currentAddress, tokenTransferLimits) {
    const valueInHumanReadableFormat = formatTokenAmount(
        transaction.value,
        transaction.tokenDecimal,
        6
    );
    const fee_in_network = formatGasFeeInNative(transaction.gasPrice, transaction.gasUsed);

    // Check if the transaction's contract address is in the whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        //console.log('Token Limits:');
        Object.entries(tokenTransferLimits).forEach(([symbol, value]) => {
           // console.log(`${symbol}: ${value}`);
        });
        // console.log(`Transaction with non-whitelisted contract detected: ${transaction.contractAddress}`);
        return; // Skip this transaction
    }
    if (transaction.from.toLowerCase() !== currentAddress.toLowerCase()) {
      //  console.log(`Skipping input transaction from address: ${transaction.from}`);
        return; // Skip input transactions
    }

    // Clean the transaction token symbol to match our tokenTransferLimits format
    const cleanTokenSymbol = transaction.tokenSymbol
        .replace(/['"“”]/g, '') // Remove single/double quotes and special quotes
        .replace(/\s+/g, '') // Remove spaces
        .trim(); // Trim any extra whitespace
    
    // Get the transfer limit from the ${TRANSFER_LIMITS_TABLE} table
    const transferLimit = tokenTransferLimits[cleanTokenSymbol] || 0.0000000001;
    const network = 'BSC';

    // Check if the transaction value exceeds the defined limit
    if (transferLimit && parseFloat(valueInHumanReadableFormat) > transferLimit) {
        // If the value exceeds the limit, insert into 'hugetransfers'
        const sqlHugeAmount = `
            INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        // console.log('Inserting BSC token transaction into hugetransfers:', transaction.hash);

        db.query(sqlHugeAmount, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from,
            to: transaction.to,
            network,
            contract_type: transaction.contractAddress,
            amount: valueInHumanReadableFormat,
            tokenSymbol: transaction.tokenSymbol,
            fee: isUsdtBscContract(transaction.contractAddress) ? 0 : fee_in_network,
        }), (err, result) => {
            if (err) {
                console.error('[BNB TOKENS]Database error during insert BSC transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('BSC token Transaction saved in hugetransfers with ID:', result.insertId);
        });

    } else {
        // If the value does not exceed the limit, insert into the original table 'bsctransactions'
        const sqlOriginalTable = `
            INSERT INTO bsctransactions (hash, fromAddress, toAddress, value, contractAddress, tokenSymbol, tokenDecimal, gas, gasPrice, gasUsed, fee_in_network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        // console.log('Inserting transaction into bsctransactions:', transaction.hash);

        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from.toLowerCase(), network),
            encryptTxParty(transaction.to.toLowerCase(), network),
            valueInHumanReadableFormat,
            encryptContract(transaction.contractAddress),
            transaction.tokenSymbol,
            transaction.tokenDecimal,
            transaction.gas,
            transaction.gasPrice,
            transaction.gasUsed,
            fee_in_network
        ], (err, result) => {
            if (err) {
                console.error('Database error during insert into bsctransactions:', err.message);
                return;
            }
            // console.log('Transaction saved in bsctransactions with ID:', result.insertId);
        });
    }
}

/*
async function getBNBPrice() {
    try {
        const response = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=binancecoin&vs_currencies=usd');
        return response.data.binancecoin.usd;
    } catch (error) {
        console.error('Error fetching BNB price in coingecko api:', error.message);
        return null;  // If the API call fails, return null
    }
}
    */

// Function to get BSC addresses from database
async function getBscAddresses() {
    return getMonitoringAddresses('BNB');
}

// Function to process addresses with delay
async function processAddressesWithDelay(addresses, tokenTransferLimits) {
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    //console.log('addresses: ',addresses)
    for (const address of addresses) {
        try {
            // console.log(' Current Processing address:', address);
            await GetBnbTransactions(address, tokenTransferLimits);
            // Wait 3 seconds between each address check to prevent rate limiting
            await delay(3000);
        } catch (error) {
            console.error(`Error processing address ${address}:`, error);
            // Continue with next address even if one fails
            continue;
        }
    }
}

// Main function to start monitoring
async function startMonitoring() {
    try {
        const addresses = await getBscAddresses();
        const tokenTransferLimits = await fetchTokenTransferLimits();

        //console.log(addresses);
        await processAddressesWithDelay(addresses, tokenTransferLimits);
       // console.log('Processed BSC token addresses:', addresses);
    } catch (error) {
        console.error('Error in BSC token monitoring cycle:', error);
    }
}

export const initBscTX= (BscRequestCycle = 300000) => {

    setInterval(async () => {
        await startMonitoring();
    }, BscRequestCycle);
}
//startMonitoring()
//// Remove the test call0x84a6517497050Ef784D8Fbc591B8437906cc443b309D4435A30179D4435A30');