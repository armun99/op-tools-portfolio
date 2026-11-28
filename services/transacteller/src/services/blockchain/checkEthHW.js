import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { logInsertError } from '../../utils/dbInsert.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Get API key from environment variables
const ETHapiKey = process.env.ETH_API_KEY_CHECK_HW || '';
const ETHapiUrl = 'https://api.etherscan.io/v2/api';

// Get the directory path in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read token transfer limits from limits.json
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));

// Define your whitelist of contract addresses in lowercase
const whitelistedContracts = [
    '0xdac17f958d2ee523a2206206994597c13d831ec7', // USDT
    '0x6b175474e89094c44da98b954eedeac495271d0f', // DAI
    '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984', // UNI
    '0xb8c77482e45f1f44de1745f52c74426c631bdd52', // BNB
    '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9', // AAVE
    '0x514910771af9ca656af840dff83e8264ecf986ca', // LINK
    '0x0bc529c00c6401aef6d220be8c6ea1667f6ad93e', // YFI
    '0xc00e94cb662c3520282e6f5717214004a7f26888', // COMP
    '0x6b3595068778dd592e39a122f4f5a5cf09c90fe2', // SUSHI
    '0x3883f5e181fccaF8410fa61e12b59bad963fb645', // THETA
    '0xc944e90c64b2c07662a292be6244bdf05cda44a7', // GRT
    '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2', // MKR
    '0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce', // SHIB
    '0x4e15361fd6b4bb609fa63c81a2be19d873717870', // FTM ERC20 on ETH (legacy token)
    '0x3506424f91fd33084466f402d5d97f05f8e3b4af', // CHZ
    '0x4f9254c83eb525f9fcf346490bbb3ed28a81c667', // CELR
    '0x0f5d2fb29fb7d3cfee444a200298f468908cc942', // MANA
    '0x8290333cef9e6d528dd5618fb97a76f268f3edd4', // ANKR
    '0xbb0e17ef65f82ab018d8edd776e8dd940327b28b', // AXS
    '0xac51066d7bec65dc4589368da368b212745d63e8', // ALICE
    '0x111111111117dc0aa78b770fa6a738034120c302', // 1INCH
    '0x888888848b652b3e3a0f34c96e00eec0f3a23f72', // TLM
    '0xf3c7cecf8cbc3066f9a87b310cebe198d00479ac', // FEG
    '0xa2b4c0af19cc16a6cfacce81f192b024d625817d', // KISHU
    '0x3845badade8e6dff049820680d1f14bd3903a5d0', // SAND
    '0xf629cbd94d3791c9250152bd8dfbdf380e2a3b9c', // ENJ
    '0x09a3ecafa817268f77be1283176b946c4ff2e608', // MIR
    '0x6c6ee5e31d828de241282b9606c8e98ea48526e2', // HOT
    '0x77fba179c79de5b7653f68b5039af940ada60ce0', // FORTH
    '0x4a220e6096b25eadb88358cb44068a3248254675', // QNT
    '0x3e9bc21c9b189c09d3fe1b824798658d5011937', // LINA
    '0x3e9bc21c9b189c09df3ef1b824798658d5011937',
    '0x43dfc4159d86f3a37a5a4b3d4580b888ad7d4ddd', // DODO
    '0xddb3422497e61e13543bea06989c0789117555c5', // COTI
    '0x69af81e73a73b40adf4f3d4223cd9b1ece623074', // MASK
    '0x00c83aecc790e8a4453e5dd3b0b4b3680501a7a7', // SKL
    '0xc011a73ee8576fb46f5e1c5751ca3b9fe0af2a6f', // SNX
    '0x0d8775f648430679a709e98d2b0cb6250d2887ef', // BAT
    '0x8ce9137d39326ad0cd6491fb5cc0cba0e089b6a9', // SXP
    '0xe28b3b32b6c345a34ff64674606124dd5aceca30', // INJ
    '0xba11d00c5f74255f56a5e366f4f77f5a186d7f55', // BAND
    '0xae12c5930881c53715b369cec7606b70d8eb229f', // C98
    '0xa91ac63d040deb1b7a5e4d4134ad23eb0ba07e14', // BEL
    '0x8a2279d4a90b6fe1c4b30fa660cc9f926797baa2', // CHR
    '0x3597bfd533a99c9aa083587b074434e61eb0a258', // DENT
    '0xfe3e6a25e6b192a42a44ecddcd13796471735acf', // REEF
    '0x92d6c1e31e14520e676a687f0a93788b716beff5', // DYDX
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // USDC
    '0x50d1c9771902476076ecfc8b2a83ad6b9355a4c9', // FTT
    '0xcc8fa225d80b9c7d42f96e9570156c65d6caaa25', // SLP
    '0x4fabb145d64652a948d72533023f6e7a623c7c53', // BUSD
    '0xd1d2eb1b1e90b638588728b4130137d262c87cae', // GALA
    '0x761d38e5ddf6ccf6cf7c55759d5210750b5d60f3', // ELON
    '0xf411903cbC70a74d22900a5de66a2dda66507255', // VRA
    '0xd417144312dbf50465b1c641d016962017ef6240', // CQT
    '0x7d1afa7b718fb893db30a3abc0cfc608aacfebb0', // POL
    '0xd533a949740bb3306d119cc777fa900ba034cd52', // CRV
    '0x1f573d6fb3f13d689ff844b4ce37794d79a7ff1c', // BNT
    '0x18aAA7115705e8be94bfFEBDE57Af9BFc265B998', // AUDIO
    '0x83e6f1e41cdd28eaceb20cb649155049fac3d5aa', // POLS
    '0xbbbbca6a901c926f240b89eacb641d8aec7aeafd', // LRC
    '0x4d224452801aced8b2f0aebe155379bb5d594381', // APE
    '0xa0b73e1ff0b80914ab6fe0444e65848c4c34450b', // CRO
    '0x4e3fbd56cd56c3e72c1403e103b45db9da5b9d2b', // CVX
    '0x0f3adc247e91c3c50bc08721355a41037e89bc20', // ANC
    '0x5cf04716ba20127f1e2297addcf4b5035000c9eb', // NKN
    '0x582d872a1b094fc48f5de31d3b73f2d9be47def1', // TON
    '0x967da4048cd07ab37855c090aaf366e4ce1b9f48', // OCEAN
    '0x408e41876cccdc0f92210600ef50372656052a38', // REN
    '0xf57e7e7c23978c3caec3c3548e3d615c346e79ff', // IMX
    '0x9e32b13ce7f2e80a01932b42553652e053d6ed8e', // METIS
    '0xb705268213d593b8fd88d3fdeff93aff5cbdcfae', // IDEX
    '0xce3f08e664693ca792cace4af1364d5e220827b2', // SAITAMA
    '0x7a58c0be72be218b41c608b7fe7c5bb630736c71', // PEOPLE
    '0xbe1a001fe942f96eea22ba08783140b9dcc09d28', // BETA
    '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', // WBTC
    '0x5faa989af96af85384b8a938c2edE4a7378d9875', // GAL
    '0xc18360217d8f7ab5e7c516566761ea12ce7f9d72', // ENS
    '0xdefa4e8a7bcba345f687a2f1456f5edd9ce97202', // KNC
    '0xb64ef51c888972c908cfacf59b47c1afbc0ab8ac', // STORJ
    '0x476c5e26a75bd202a9683ffd34359c0cc15be0ff', // SRM
    '0x0de05f6447ab4d22c8827449ee4ba2d5c288379b', // OOKI
    '0x7b4328c127b85369d9f82ca0503b000d09cf9180', // DC
    '0x5a98fcbea516cf06857215779fd812ca3bef1b32', // LDO
    '0xaea46a60368a7bd060eec7df8cba43b7ef41ad85', // FET
    '0xff20817765cb7f73d4bde2e66e067e58d11095c2', // AMP
    '0xd46ba6d942050d489dbd938a2c909a5d5039a161', // AMPL
    '0x6de037ef9ad2725eb40118bb1702ebb27e4aeb24', // RNDR
    '0xb59490ab09a0f526cc7305822aC65f2ab12f9723', // LIT
    '0xd33526068d116ce69f19a9ee46f0bd304f21a51f', // RPL
    '0xf1f955016ecbcd7321c7266bccfb96c68ea5e49b', // RLY
    '0x7dd9c5cba05e151c895fde1cf355c9a1d5da6429', // GLM
    '0x0b38210ea11411557c13457d4da7dc6ea731b88a', // API3
    '0x6982508145454ce325ddbe47a25d4ec3d2311933', // PEPE
    '0x9813037ee2218799597d83d4a5b6f3b6778218d9', // BONE
    '0x7420b4b9a0110cdc71fb720908340c03f9bc03ec', // JASMY
    '0x45804880de22913dafe09f4980848ece6ecbaf78', // PAXG
    '0x5b7533812759b45c2b44c19e320ba2cd2681b542', // AGIX
    '0xafcdd4f666c84fed1d8bd825aa762e3714f652c9', // VINU
    '0x4691937a7508860f876c9c0a2a617e7d9e945d4b', // WOO
    '0x6dea81c8171d0ba574754ef6f8b412f2ed88c54d', // LQTY
    '0x12b6893ce26ea6341919fe289212ef77e51688c8', // TAMA
    '0x3f382dbd960e3a9bbceae22651e88158d2791550', // GHST
    '0x5283d291dbcf85356a21ba090e6db59121208b44', // BLUR
    '0xed04915c23f00a313a544955524eb7dbd823143d', // ACH
    '0x4c19596f5aaff459fa38b0f7ed92f11ae6543784', // TRU
    '0xcf0c122c6b73ff809c693db761e7baebe62b6a2e', // FLOKI
    '0xc03fbf20a586fa89c2a5f6f941458e1fbc40c661', // COMBO
    '0x7f792db54b0e580cdc755178443f0430cf799aca', // VOLT
    '0x6e2a43be0b1d33b726f0ca3b8de60b3482b8b050', // ARKM
    '0xd47bdf574b4f76210ed503e0efe81b58aa061f3d', // TRVL
    '0x163f8c2467924be0ae7b5347228cabf260318753', // WLD
    '0x814e0908b12a99fecf5bc101bb5d0b8b5cdf7d26', // MDT
    '0x9d65ff81a3c488d585bbfb0bfe3c7707c7917f54', // SSV
    '0x7d8146cf21e8d7cbe46054e01588207b51198729', // BOB
    '0x58b6a8a3302369daec383334672404ee733ab239', // LPT
    '0x0305f515fa978cf87226cf8a9776d25bcfb2cc0b', // PEPE2
    '0x5732046a883704404f284ce41ffadd5b007fd668', // BLZ
    '0x14778860e937f509e651192a90589de711fb88a9', // CYBER
    '0x441761326490cacf7af299725b6292597ee822c2', // UNFI
    '0x3c3a81e81dc49a522a592e7622a7e711c06bf354', // MNT
    '0xbc396689893d065f41bc2c6ecbeE5e0085233447', // PERP
    '0x88df592f8eb5d7bd38bfeF7deb0fbc02cf3778a0', // TRB
    '0x8ab7404063ec4dbcfdf4598215992dc3f8ec853d7', // AKRO
    '0x4b9278b94a1112cad404048903b8d343a810b07e', // HIFI
    '0x4385328cc4d643ca98dfea734360c0f596c83449', // TOMI
    '0x25f8087ead173b73d6e8b84329989a8eea16cf73', // YGG
    '0xb131f4a55907b10d1f0a50d8ab8fa09ec342cd74', // MEME
    '0x64bc2ca1be492be7185faa2c8835d9b824c8a194', // BIGTIME
    '0x430ef9263e76dae63c84292c3409d61c598e9682', // PYR
    '0xb62e45c3df611dce236a6ddc7a493d79f9dfadef', // WSM
    '0x8e6cd950ad6ba651f6dd608dc70e5886b1aa6b24', // STARL
    '0xa9b1eb5908cfc3cdf91f9b8b3a74108598009096', // AUCTION
    '0x1cf4592ebffd730c7dc92c1bdffdfc3b9efcf29a', // WAVES
    '0xa3ee21c306a700e682abcdfe9baa6a08f3820419', // CTC
    '0x38e382f74dfb84608f3c1f10187f6bef5951de93', // MUBI
    '0x595832f8fc6bf59c85c527fec3740a1b7a361269', // POWR
    '0xcdf7028ceab81fa0c6971208e83fa7872994bee5', // T
    '0x808507121b80c02388fad14726482e061b8da827', // PENDLE
    '0xe41d2489571d322189246dafa5ebde1f4699f498', // ZRX
    '0x3432b6a60d23ca0dfca7761b7ab56459d9c964d0', // FXS
    '0x0f2d719407fdbeff09d87557abb7232601fd9f29', // SYN
    '0x31c8eacbffdd875c74b94b077895bd78cf1e64a3', // RAD
    '0x04fa0d235c4abf4bcf4787af4cf447de572ef828', // UMA
    '0x8457ca5040ad67fdebbcc8edce889a335bc0fbfb', // ALT
    '0x1776e1f26f98b1a5df9cd347953a26dd3cb46671', // NMR
    '0x3593d125a4f7849a1b059e64f4517a86dd60c95d', // OM
    '0xba50933c268f567bdc86e1ac131be072c6b0b71a', // ARPA
    '0x607f4c5bb672230e8672085532f7e901544a7375', // RLC
    '0xfaba6f8e4a5e8ab82f62fe7c39859fa577269be3', // ONDO
    '0x3429d03c6f7521aec737a0bbf2e5ddcef2c3ae31', // PIXEL
    '0x62d0a8458ed7719fdaf978fe5929c6d342b0bfce', // BEAMX
    '0x24fcfc492c1393274b6bcd568ac9e225bec93584', // MAVIA
    '0xca14007eff0db1f8135f4c25b34de49ab0d42766', // STRK
    '0x090185f2135308bad17527004364ebcc2d37e5f6', // SPELL
    '0x1bbe973bef3a977fc51cbed703e8ffdefe001fed', // PORTAL
    '0x2a79324c19ef2b89ea98b23bc669b7e7c9f8a517', // WAXP
    '0x3472a5a71965499acd81997a54bba8d852c6e53d', // BADGER
    '0x7da2641000cbb407c329310c461b2cb9c70c3046', // AGI
    '0xaf5191b0de278c7286d6c7cc6ab6bb8a73ba2cd6', // STG
    '0xf8c3527cc04340b208c854e985240c02f7b7793f', // FRONT
    '0x4507cef57c46789ef8d1a19ea45f4216bae2b528', // TOKEN
    '0x0f51bb10119727a7e5ea3538074fb341f56b09ad', // DAO
    '0x57e114b691db790c35207b2e685d4a43181e6061', // ENA
    '0xb528edbef013aff855ac3c50b381f253af13b997', // AEVO
    '0x91af0fbb28aba7e31403cb457106ce79397fd4e6', // AERGO
    '0xf091867ec603a6628ed83d274e835539d82e9cc8', // ZETA
    '0xa0246c9032bc3a600820415ae600c6388619a14d', // FARM
    '0x320623b8e4ff03373931769a31fc52a4e78b5d70', // RSR
    '0x41e5560054824ea6b0732e656e3ad64e20e94e45', // CVC
    '0xde30da39c46104798bb5aa3fe8b9e0e1f348163f', // GTC
    '0x6985884c4392d348587b19cb9eaaf157f13271cd', // ZRO
    '0x3ffeea07a27fab7ad1df5297fa75e77a43cb5790', // PEIPEI
    '0xfe0c30065b384f05761f15d0cc899d4f9f9cc0eb', // ETHFI
    '0xec67005c4e498ec7f55e092bd1d35cbC47C91892', // MLN
    '0xd795eb12034c2b77d787a22292c26fab5f5c70aa', // PIXFI
    '0x7abc8a5768e6be61a6c693a6e4eacb5b60602c4d', // CXT
    '0x9c7beba8f6ef6643abd725e45a4e8387ef260649', // G
    '0x812ba41e071c7b7fa4ebcfb62df5f45f6fa853ee', // NEIROCTO
    '0xa35923162c49cf95e6bf26623385eb431ad920d3', // TURBO
    '0xec53bf9167f50cdeb3ae105f56099aaab9061f83', // EIGEN
    '0x84ca8bc7997272c7cfb4d0cd3d55cd942b3c9419', // DIA
    '0xc5f0f7b66764f6ec8c8dff7ba683102295e16409', // FDUSD
    '0x68749665ff8d2d112fa859aa293f07a622782f38', // XAUT
    '0x57b946008913b82e4df85f501cbaed910e58d26c', // POND
    '0x80c62fe4487e1351b47ba49809ebd60ed085bf52', // CLV
    '0x6f259637dcd74c767781e37bc6133cd6a68aa161', // HT
    '0x44ff8620b8ca30902395a7bd3f2407e1a091bf73', // VIRTUAL
    '0xbe0ed4138121ecfc5c0e56b40517da27e6c5226b', // ATH
    '0xa2cd3d43c775978a96bdbf12d733d5a1ed94fb18', // XCN
    '0xde4ee8057785a7e8e800db58f9784845a5c2cbd6', // DEXE
    '0x3073f7aaa4db83f95e9fff17424f71d4751a3073', // MOVE
    '0xe66747a101bff2dbA3697199dccE5b743b454759', // GT
    '0x58d97b57bb95320f9a05dc918aef65434969c2b2', // MORPHO
    '0xf8f173e20e15f3b6cb686fb64724d370689de083', // HEI
    '0x8ab7404063ec4dbcfd4598215992dc3f8ec853d7',  // KAON
   '0xd55c9fb62e176a8eb6968f32958fefdd0962727e', // GLMR
   '0x75231f58b43240c9718dd58b4967c5114342a86c', // SUSHI
   '0x54d2252757e1672eead234d27b1270728ff90581',
   '0x56072c95faa701256059aa122697b133aded9279', 
   '0x9cdf242ef7975d8c68d5c1f5b6905801699b1940', 
   '0xe0f63a424a4439cbe457d80e4f4b51ad25b2c56c', 
   '0xb62132e35a6c13ee1ee0f84dc5d40bad8d815206', 
   '0xc71b5f631354be6853efe9c3ab6b9590f8302e81',           
   '0xe53ec727dbdeb9e2d5456c3be40cff031ab40a55', 
   '0x643c4e15d7d62ad0abec4a9bd4b001aa3ef52d66', 
   '0x8d0d000ee44948fc98c9b98a4fa4921476f08b0d', 
   '0xc4441c2be5d8fa8126822b9929ca0b81ea0de38e',
   '0x5afe3855358e112b5647b952709e6165e1c1eeee',
   '0x4dc26fc5854e7648a064a4abd590bbe71724c277',
   '0x38e68a37e401f7271568cecaac63c6b1e19130b4', 
   '0x32353a6c91143bfd6c7d363b546e62a9a2489a20', 
   '0x6c5ba91642f10282b576d91922ae6448c9d52f4e', 
   '0xf17e65822b568b3903685a7c9f496cf7656cc6c2', 
   '0xe2ad0bf751834f2fbdc62a41014f84d67ca1de2a', 
   '0x2ee7097bfdd98fce2ac08a1896038a7cd9aaed81', 
   '0xabd4c63d2616a5201454168269031355f4764337', 
   '0xf0db65d17e30a966c2ae6a21f6bba71cea6e9754', 
   '0x45e02bc2875a2914c4f585bbf92a6f28bc07cb70', 
   '0xa227cc36938f0c9e09ce0e64dfab226cad739447', 
   '0x868fced65edbf0056c4163515dd840e9f287a4c3', 
   '0x0fc2a55d5bd13033f1ee0cdd11f60f7efe66f467', 
   '0xcedbea37c8872c4171259cdfd5255cb8923cf8e7', 
   '0xfa1c09fc8b491b6a4d3ff53a10cad29381b3f949', 
   '0x24a3d725c37a8d1a66eb87f0e5d07fe67c120035', 
   '0xdef1ca1fb7fbcdc777520aa7f396b4e015f497ab', 
   '0x52a8845df664d76c69d2eea607cd793565af42b8', 
   '0x000006c2a22ff4a44ff1f5d0f2ed65f781f55555', 
   '0x6e15a54b5ecac17e58dadeddbe8506a7560252f9', 
   '0x01791f726b4103694969820be083196cc7c045ff', 
   '0xfab99fcf605fd8f4593edb70a43ba56542777777', 
   '0x904567252d8f48555b7447c67dca23f0372e16be', 
   '0x66fd8de541c0594b4dccdfc13bf3a390e50d3afd', 
   '0x699ccf919c1dfdfa4c374292f42cadc9899bf753', 
   '0x1f5fc5c3c8b0f15c7e21af623936ff2b210b6415',
   '0xf3e4872e6a4cf365888d93b6146a2baa7348f1a4',
   '0x423a63dfe8d82cd9c6568c92210aa537d8ef6885',
   '0x56a3ba04e95d34268a19b2a4474dc979babdaf76',
   '0x940a2db1b7008b6c776d4faaca729d6d4a4aa551',
   '0xfc82bb4ba86045af6f327323a46e80412b91b27d',
   '0x3b50805453023a91a8bf641e279401a0b23fa6f9',
   '0x744d70fdbe2ba4cf95131626614a1763df805b9e',
   '0x8b1484d57abbe239bb280661377363b03c89caea',
   '0x6033f7f88332b8db6ad452b7c6d5bb643990ae3f',
   '0x3Da932456D082CBa208FEB0B096d49b202Bf89c8',
   '0x699f088b5dddcaafb7c4824db5b10b57b37cb0c66',
   '0xd9Fcd98c322942075A5C3860693e9f4f03AAE07b',
   '0x4c9edd5852cd905f086c759e8383e09bff1e68b3',
   '0xcf5104d094e3864cfcbda43b82e1cefd26a016eb',
   '0x6b7774cb12ed7573a7586e7d0e62a2a563ddd3f0',
   '0x66761fa41377003622aee3c7675fc7b5c1c2fac5',
   '0xb2617246d0c6c0087f18703d576831899ca94f01',
   '0x6f40d4a6237c257fff2db00fa0510deeecd303eb',
   '0xe1be424f442d0687129128c6c38aace44f8c8dbc',
   '0xae7ab96520de3a18e5e111b5eaab095312d7fe84',
   '0xc43c6bfeda065fe2c4c11765bf838789bd0bb5de',
   '0x0581ccdf2d9bca21baeff8b32b2551fd49cf70aa',
   '0x8408d45b61f5823298f19a09b53b7339c0280489',
   '0x675b68aa4d9c2d3bb3f0397048e62e6b7192079c',
   '0x4d1c297d39c5c1277964d0e3f8aa901493664530',
   '0x467bccd9d29f223bce8043b84e8c8b282827790f',
   '0x50f41f589afaca2ef41fdf590fe7b90cd26dee64',
   '0xaaee1a9723aadb7afa2810263653a34ba2c21c7a',
   '0xd0ec028a3d21533fdd200838f39c85b03679285d',
   '0xe6bfd33f52d82ccb5b37e16d3dd81f9ffdabbb195',
   '0x259338656198ec7a76c729514d3cb45dfbf768a1',
   '0x28d38dF637dB75533bD3F71426F3410a82041544',
   '0x1bAB804803159aD84b8854581AA53AC72455614E',
   '0x6055dc6ff1077eebe5e6d2ba1a1f53d7ef8430de',
   
   
    // --- added from networks_contracts CSV (ETH) 2026-10-14 ---
    '0x14c3abf95cb9c93a8b82c1cdcb76d72cb87b2d4c', // AAPLON
    '0x3859385363f7bb4dfe42811ccf3f294fcd41dd1d', // ABTON
    '0x3e76dd57e649a263a532cc9bcc58b32a065fb2a4', // ACN
    '0xaba9ae731aad63335c604e5f6e6a5db2e05f549d', // ACNON
    '0x216b3643ff8b7bb30d8a48e9f1bd550126202add', // ACU
    '0x7042a8ffc7c7049684bfbc2fcb41b72380755a43', // ADBEON
    '0xff7cf16aa2ffc463b996db2f7b7cf0130336899d', // AGGON
    '0x0c1f3412a44ff99e40bf14e06e5ea321ae7b3938', // AMDON
    '0x5bf1b2a808598c0ef4af1673a5457d86fe6d7b3d', // ARMON
    '0xe51ba774ebf6392c45bf1d9e6b334d07992460d3', // ASMLON
    '0xa6c0c097741d55ecd9a3a7def3a8253fd022ceb9', // AVA
    '0x0d54d4279b9e8c54cd8547c2c75a8ee81a0bcae8', // AVGOON
    '0xa27ec0006e59f245217ff08cd52a7e8b169e62d2', // AZTEC
    '0x41765f0fcddc276309195166c7a62ae522fa09ef', // BABAON
    '0x57270d35a840bc5c094da6fbeca033fb71ea6ab0', // BAON
    '0x4f2b33840227ddd0e28da8d4185d6fa07adfed87', // BASED
    '0xd459eceddafcc1d876a3be7290a2e16e801073a3', // BB
    '0x9d4c6ad12b55e4645b585209f90cc26614061e91', // BIDUON
    '0xb1110919016846972056ab995054d65560d5f05e', // BILL
    '0xcb1592591996765ec0efc1f92599a19767ee5ffa', // BIO
    '0xd8a271974e8edae9d7b58e3370dc1669427503f4', // BLEND
    '0x086f405146ce90135750bbec9a063a8b20a8bffb', // BREV
    '0xcccccccccc33d538dbc2ee4feab0a7a1ff4e8a94', // CFG
    '0x0c8276e4fec072cf7854be69c70f7773d1610857', // COSTON
    '0x980a1001ee94e54142b231f44c7ca7c9df71fbe1', // CSCOON
    '0x8f3e41b378ae010c46d255f36bfc1d303b52dceb', // CVXON
    '0x0f81001ef0a83ecce5ccebf63eb302c70a39a654', // DOLO
    '0x951f086a127e280724fd93ccc543f65065afeb5e', // DOS
    '0xb0076de78dc50581770bba1d211ddc0ad4f2a241', // EDGE
    '0x699f088b5dddcafb7c4824db5b10b57b37cb0c66', // ENSO
    '0x94314a14df63779c99c0764a30e0cd22fa78fc0e', // EPIC
    '0x031de51f3e8016514bd0963d0b2ab825a591db9a', // ESP
    '0x9d1a7a3191102e9f900faa10540837ba84dcbae7', // EURI
    '0xf72936fa8afc808c99eb76e620a98ddc6a7a53d1', // FON
    '0xd904bcf89b7cedf5c89f9df7e829191d695f847e', // GEON
    '0x423d42e505e64f99b6e277eb7ed324cc5606f139', // GLDON
    '0x71d24baeb0a033ec5f90ff65c4210545af378d97', // GMEON
    '0xad29f2723fcdbcf665f210f25e06f97477e417cf', // GRVT
    '0xdb57d9c14e357fc01e49035a808779df41e9b4e2', // GSON
    '0xe76c5b78f93909d34404e9eb4c1f19e7582a5de1', // H
    '0xe7c6bf469e97eeb0bfb74c8dbff5bd47d4c1c98a', // HSK
    '0x25d3f236b2d61656eebdea86ac6d42168e340011', // IBMON
    '0xfeff7a377a86462f5a2a872009722c154707f09e', // IEFAON
    '0xfda09936dbd717368de0835ba441d9e62069d36f', // INTCON
    '0x03c1ec4ca9dbb168e6db0def827c085999cbffaf', // JPMON
    '0x3f80b1c54ae920be41a77f8b902259d48cf24ccf', // KERNEL
    '0x118b70df4f06fa5678e7d543e6066e028c8ea0c0', // KITE
    '0x232ce3bd40fcd6f80f3d55a522d03f25df784ee2', // LIGHTER
    '0xf192957ae52db3eb088654403cc2eded014ae556', // LLYON
    '0xa29dc2102dfc2a0a4a5dcb84af984315567c9858', // MAON
    '0x4c82c8cd9a218612dce60b156b73a36705645e3b', // MCDON
    '0xf404e5f887dbd5508e16a1198fcdd5de1a4296b8', // MRVLON
    '0xb812837b81a3a6b81d7cd74cfb19a7f2784555e5', // MSFTON
    '0xcabd955322dfbf94c084929ac5e9eca3feb5556f', // MSTRON
    '0x11eef04c884e24d9b7b4760e7476d06ddf797f36', // MX
    '0xf57d49646621f563b0b905afc8336923ac569ec5', // NEX
    '0x032dec3372f25c41ea8054b4987a7c4832cdb338', // NFLXON
    '0xd8e26fcc879b30cb0a0b543925a2b3500f074d81', // NKEON
    '0x6e6f6d696e61decd6605bd4a57836c5db6923340', // NOM
    '0x1f57da732a77636d913c9a75d685b26cc85dcc3a', // OL
    '0x7977bf3e7e0c954d12cdca3e013adaf57e0b06e0', // OPN
    '0x0ce36d199bd6851788e03392568849394cbde722', // PALLON
    '0xd08ddb436e731f32455fe302723ee0fd2e9e8706', // PBRON
    '0x3ce219d498d807317f840f4cb0f03fa27dd65046', // PEPON
    '0x06954faa913fa14c28eb1b2e459594f22f33f3de', // PFEON
    '0x339ce23a355ed6d513dd3e1462975c4ecd86823a', // PGON
    '0x0c666485b02f7a87d21add7aeb9f5e64975aa490', // PLTRON
    '0x4c1746a800d224393fe2470c70a35717ed4ea5f1', // PLUME
    '0x6bef15d938d4e72056ac92ea4bdd0d76b1c4ad29', // PROVE
    '0x0e397938c1aa0680954093495b70a9f5e2249aba', // QQQON
    '0xba5bde662c17e2adff1075610382b9b691296350', // RARE
    '0x17205fab260a7a6383a81452ce6315a39370db97', // RAVE
    '0x526526528f35ac738177003b8773b402b8df8143', // RE
    '0x32b4d049fe4c888d2b92eecaf729f44df6b1f36e', // ROBO
    '0xfdffb411c4a70aa7c95d5c981a6fb4da867e1111', // SAHARA
    '0xf15fbc1349ab99abad63db3f9a510bf413be3bef', // SBUXON
    '0xc20059e0317de91738d13af027dfc4a50781b066', // SPK
    '0xfedc5f4a6c38211c1338aa411018dfaf26612c08', // SPYON
    '0xe6bfd33f52d82ccb5b37e16d3dd81f9ffdabb195', // SXT
    '0x10dea67478c5f8c5e2d90e5e9b26dbe60c54d800', // TAIKO
    '0x000000fa00b200406de700041cfc6b19bbfb4d13', // TOWNS
    '0x77146784315ba81904d654466968e3a7c196d1f3', // TREE
    '0x228bec415ade4b61d7caf0adf8c91eac587ba369', // TRIA
    '0x3cafdbfe682aec17d5ace2f97a2f3ab3dcf6a4a9', // TSMON
    '0x5bcd8195e3ef58f677aef9ebc276b5087c027050', // UBERON
    '0x7c488cfc874ca9f34e7bdbd0410c27ce6d6af5f9', // UNGON
    '0xdc035d45d973e3ec169d2276ddab16f1e407384f', // USDS
    '0xac37c20c1d0e5285035e056101a64e263ff94a41', // VON
    '0x0752163d221d3d5d4b6e98bd616b22bd2b453964', // VRTON
    '0x2a3bff78b79a009976eea096a51a948a3dc00e34', // WILD
    '0xda5e1988097297dcdc1f90d4dfe7909e847cbef6', // WLFI
    '0xa12cc123ba206d4031d1c7f6223d1c2ec249f4f3', // ZAMA
];

// Function to get ETH addresses from database
async function getEthAddresses() {
    return getMonitoringAddresses('ETH');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch token transfer limits from ${TRANSFER_LIMITS_TABLE} table
async function fetchTokenTransferLimits() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`, (err, results) => {
            if (err) {
                reject(err);
            } else {
                const limits = {};
                results.forEach(row => {
                    limits[row.symbol] = row.limit_value;
                });
                resolve(limits);
            }
        });
    });
}

// Function to process addresses with delay
async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'ETH', checker: 'eth-hw', delayMs: 3000 },
        async (address) => {
            await GetEthTransactions(address, tokenTransferLimits);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[ETH] Starting monitoring cycle...');
    const tokenTransferLimits = await fetchTokenTransferLimits();
    await processAddressesWithDelay(tokenTransferLimits);
    console.log('[ETH] Monitoring cycle completed');
}

// Function to fetch transactions
async function GetEthTransactions(address, tokenTransferLimits) {
    const params = {
        chainid: 1,
        module: 'account',
        action: 'tokentx',
        address: address,
        page: 1,
        offset: 14,
        startblock: 0,
        endblock: 99999799,
        sort: 'desc',
        apikey: ETHapiKey
    };

    try {
        const response = await axios.get(ETHapiUrl, { params });
        const transactions = response.data.result;
        if (Array.isArray(transactions)) {
            transactions.forEach(transaction => {
                saveTransaction(transaction, address, tokenTransferLimits);
            });
        } else {
            // console.log('[ETH] No transactions found or invalid response for address:', address);
        }
    } catch (error) {
        console.error('[ETH] Error fetching transactions:', error.message);
    }
}

function saveTransaction(transaction, currentAddress, tokenTransferLimits) {
    const valueInHumanReadableFormat = (transaction.value / Math.pow(10, transaction.tokenDecimal)).toFixed(3);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    // Check if the transaction`s contract address is in the whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        // console.log(`Transaction with non-whitelisted contract detected: ${transaction.contractAddress}`);
        return; // Skip this transaction
    }

    // Check if the transaction is an output from the monitored address
    if (transaction.from.toLowerCase() !== currentAddress.toLowerCase()) {
        // console.log(`Skipping input transaction from address: ${transaction.from}`);
        return; // Skip input transactions
    }

    // Get the transfer limit from the ${TRANSFER_LIMITS_TABLE} table
    const transferLimit = tokenTransferLimits[transaction.tokenSymbol] || 0.0000000001;
    const network = 'ERC20';

    // Check if the transaction value exceeds the defined limit
    if (transferLimit && parseFloat(valueInHumanReadableFormat) > transferLimit) {
        // If the value exceeds the limit, insert into 'hugetransfers'
        const sqlHugeAmount = `
            INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        // console.log('Inserting transaction into hugetransfers from ETH network:', transaction.hash);

        db.query(sqlHugeAmount, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from.toLowerCase(),
            to: transaction.to.toLowerCase(),
            network,
            contract_type: transaction.contractAddress,
            amount: valueInHumanReadableFormat,
            tokenSymbol: transaction.tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                logInsertError(err, 'Database error during insert into hugetransfers from ETH network:');
                return;
            }
            // console.log('Transaction saved in hugetransfers with ID from ETH network:', result.insertId);
        });

    } else {
        const sqlOriginalTable = `
            INSERT IGNORE INTO ethtransactions (hash, fromAddress, toAddress, value, contractAddress, tokenSymbol, tokenDecimal, gas, gasPrice, gasUsed, fee)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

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
                return;
            }
            // console.log('Transaction saved in ethtransactions with ID:', result.insertId);
        });
    }
}

export const initEthTX = (gapMs = evmCycleGapMs('ETH', 25000)) => {
    startMonitorLoop({
        name: 'ETH-HW',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 2500,
    });
};