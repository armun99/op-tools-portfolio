-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: mysql_db:3306
-- Generation Time: Jun 09, 2026 at 11:12 AM
-- Server version: 9.1.0
-- PHP Version: 8.2.8

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `trondatabase`
--

-- --------------------------------------------------------

--
-- Table structure for table `addressbook`
--

DROP TABLE IF EXISTS `addressbook`;
CREATE TABLE `addressbook` (
  `address` varchar(255) NOT NULL,
  `label` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `announcements`
--

DROP TABLE IF EXISTS `announcements`;
CREATE TABLE `announcements` (
  `id` int NOT NULL,
  `title` varchar(500) NOT NULL,
  `newsource` varchar(255) DEFAULT NULL,
  `date_scraped` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `is_new` tinyint(1) DEFAULT '0',
  `mainsource` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `arbtransfers`
--

DROP TABLE IF EXISTS `arbtransfers`;
CREATE TABLE `arbtransfers` (
  `id` int NOT NULL,
  `hash` varchar(100) NOT NULL,
  `from` varchar(100) NOT NULL,
  `to` varchar(100) NOT NULL,
  `amount` decimal(36,18) NOT NULL,
  `currency` varchar(20) DEFAULT NULL,
  `contract_type` varchar(50) DEFAULT NULL,
  `fee` decimal(36,18) DEFAULT NULL,
  `network` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `avax`
--

DROP TABLE IF EXISTS `avax`;
CREATE TABLE `avax` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(18,8) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_avax_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `bch`
--

DROP TABLE IF EXISTS `bch`;
CREATE TABLE `bch` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(20,8) NOT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `contract_type` varchar(50) DEFAULT NULL,
  `fee` decimal(20,8) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `bnb`
--

DROP TABLE IF EXISTS `bnb`;
CREATE TABLE `bnb` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(30,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(30,18) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `book`
--

DROP TABLE IF EXISTS `book`;
CREATE TABLE `book` (
  `id` int NOT NULL,
  `address` varchar(255) NOT NULL,
  `label` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `bsctransactions`
--

DROP TABLE IF EXISTS `bsctransactions`;
CREATE TABLE `bsctransactions` (
  `id` int NOT NULL,
  `hash` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `fromAddress` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `toAddress` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `value` decimal(30,18) DEFAULT NULL,
  `contractAddress` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `tokenSymbol` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `tokenDecimal` int DEFAULT NULL,
  `gas` int DEFAULT NULL,
  `gasPrice` decimal(20,0) DEFAULT NULL,
  `gasUsed` int DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `fee_in_network` decimal(20,8) DEFAULT NULL,
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP,
  `type` varchar(10) COLLATE utf8mb4_general_ci DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `btc`
--

DROP TABLE IF EXISTS `btc`;
CREATE TABLE `btc` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,7) DEFAULT NULL,
  `fee` decimal(18,7) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `contract_type` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cardano`
--

DROP TABLE IF EXISTS `cardano`;
CREATE TABLE `cardano` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `fromAddress` varchar(255) NOT NULL,
  `toAddress` varchar(255) NOT NULL,
  `value` decimal(20,8) NOT NULL,
  `tokenSymbol` varchar(10) DEFAULT 'ADA',
  `fee` decimal(20,8) DEFAULT '0.00000000',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `currency_limits`
--

DROP TABLE IF EXISTS `currency_limits`;
CREATE TABLE `currency_limits` (
  `id` int NOT NULL,
  `currency` varchar(50) NOT NULL,
  `limit_value` decimal(65,18) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `doge`
--

DROP TABLE IF EXISTS `doge`;
CREATE TABLE `doge` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(30,8) NOT NULL,
  `fee` decimal(18,7) DEFAULT NULL,
  `from` varchar(255) NOT NULL,
  `to` varchar(255) NOT NULL,
  `contract_type` varchar(100) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_doge_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `eth`
--

DROP TABLE IF EXISTS `eth`;
CREATE TABLE `eth` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(18,8) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ethspndwaltsmntr`
--

DROP TABLE IF EXISTS `ethspndwaltsmntr`;
CREATE TABLE `ethspndwaltsmntr` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(38,18) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(38,18) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ethtransactions`
--

DROP TABLE IF EXISTS `ethtransactions`;
CREATE TABLE `ethtransactions` (
  `ID` int NOT NULL,
  `hash` varchar(255) DEFAULT NULL,
  `fromAddress` varchar(255) NOT NULL,
  `toAddress` varchar(255) NOT NULL,
  `value` decimal(20,8) DEFAULT NULL,
  `contractAddress` varchar(50) DEFAULT NULL,
  `tokenSymbol` varchar(255) NOT NULL,
  `tokenDecimal` decimal(20,8) DEFAULT NULL,
  `gas` decimal(20,8) DEFAULT NULL,
  `gasPrice` decimal(20,8) DEFAULT NULL,
  `gasUsed` decimal(20,8) DEFAULT NULL,
  `fee` decimal(20,8) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `network` varchar(255) NOT NULL DEFAULT 'erc20',
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `eth_arb`
--

DROP TABLE IF EXISTS `eth_arb`;
CREATE TABLE `eth_arb` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(28,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(18,8) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `Eth_op`
--

DROP TABLE IF EXISTS `Eth_op`;
CREATE TABLE `Eth_op` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(36,10) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(36,10) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `exchange_excluded_symbols`
--

DROP TABLE IF EXISTS `exchange_excluded_symbols`;
CREATE TABLE `exchange_excluded_symbols` (
  `id` int UNSIGNED NOT NULL,
  `exchange` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'e.g. gate, kucoin, mexc, bybit',
  `symbol` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Base asset symbol, same as in excludedSymbols arrays',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Symbols to skip when monitoring prices for a given exchange';

-- --------------------------------------------------------

--
-- Table structure for table `failedtrxs`
--

DROP TABLE IF EXISTS `failedtrxs`;
CREATE TABLE `failedtrxs` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `sender` varchar(255) NOT NULL,
  `receiver` varchar(255) NOT NULL,
  `isnew` tinyint(1) NOT NULL DEFAULT '0',
  `network` varchar(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ftmtransfers`
--

DROP TABLE IF EXISTS `ftmtransfers`;
CREATE TABLE `ftmtransfers` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(20,12) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_ftmtransfers_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `hugetransfer`
--

DROP TABLE IF EXISTS `hugetransfer`;
CREATE TABLE `hugetransfer` (
  `ID` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(30,10) DEFAULT NULL,
  `from` varchar(255) NOT NULL,
  `to` varchar(255) NOT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(50) DEFAULT NULL,
  `fee` decimal(20,8) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `network` varchar(50) NOT NULL,
  `type` varchar(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `hugetransfers1`
--

DROP TABLE IF EXISTS `hugetransfers1`;
CREATE TABLE `hugetransfers1` (
  `ID` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(30,10) DEFAULT NULL,
  `from` varchar(255) NOT NULL,
  `to` varchar(255) NOT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(50) DEFAULT NULL,
  `fee` decimal(20,8) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `network` varchar(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `hwtron`
--

DROP TABLE IF EXISTS `hwtron`;
CREATE TABLE `hwtron` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(20,5) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `contract_type` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ltc`
--

DROP TABLE IF EXISTS `ltc`;
CREATE TABLE `ltc` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(30,8) NOT NULL,
  `from` varchar(255) NOT NULL,
  `to` varchar(255) NOT NULL,
  `contract_type` varchar(100) NOT NULL,
  `fee` decimal(18,9) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_ltc_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `matic`
--

DROP TABLE IF EXISTS `matic`;
CREATE TABLE `matic` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(36,18) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `blockNumber` bigint DEFAULT NULL,
  `fee` decimal(36,18) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `matictransfers`
--

DROP TABLE IF EXISTS `matictransfers`;
CREATE TABLE `matictransfers` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(18,6) DEFAULT NULL,
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `mexc_delist_states`
--

DROP TABLE IF EXISTS `mexc_delist_states`;
CREATE TABLE `mexc_delist_states` (
  `id` int NOT NULL,
  `month_name` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'نام ماه: august, july, june',
  `delist_data` json NOT NULL COMMENT 'آرایه JSON شامل تمام آیتم‌های دیلیست شده',
  `last_updated` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'آخرین زمان بروزرسانی',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'زمان ایجاد'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='جدول ذخیره وضعیت MEXC delist ماه‌های مختلف';

-- --------------------------------------------------------

--
-- Table structure for table `monitored_addresses`
--

DROP TABLE IF EXISTS `monitored_addresses`;
CREATE TABLE `monitored_addresses` (
  `id` int NOT NULL,
  `address` varchar(42) NOT NULL,
  `network` varchar(20) NOT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `added_date` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `added_by` varchar(100) DEFAULT 'system'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `optransfers`
--

DROP TABLE IF EXISTS `optransfers`;
CREATE TABLE `optransfers` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(20,8) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
CREATE TABLE `permissions` (
  `id` int NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'general',
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_system` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
CREATE TABLE `roles` (
  `id` int NOT NULL,
  `name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_system` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
CREATE TABLE `role_permissions` (
  `id` int NOT NULL,
  `role_id` int NOT NULL,
  `permission_id` int NOT NULL,
  `granted_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `granted_by` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `SOL`
--

DROP TABLE IF EXISTS `SOL`;
CREATE TABLE `SOL` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(36,18) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT 'H',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_sol_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sources`
--

DROP TABLE IF EXISTS `sources`;
CREATE TABLE `sources` (
  `id` varchar(255) NOT NULL,
  `title` varchar(255) DEFAULT NULL,
  `code` varchar(255) DEFAULT NULL,
  `price_source` varchar(255) DEFAULT NULL,
  `exchange_code` varchar(255) DEFAULT NULL,
  `threshold` decimal(5,2) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `spendeth`
--

DROP TABLE IF EXISTS `spendeth`;
CREATE TABLE `spendeth` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `fee` decimal(36,18) DEFAULT NULL,
  `blockNumber` bigint DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `spendFeeTable`
--

DROP TABLE IF EXISTS `spendFeeTable`;
CREATE TABLE `spendFeeTable` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `energy_fee` decimal(18,6) DEFAULT NULL,
  `net_fee` decimal(18,6) DEFAULT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `currency` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `spendfeetableeth`
--

DROP TABLE IF EXISTS `spendfeetableeth`;
CREATE TABLE `spendfeetableeth` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `fromAddress` varchar(255) DEFAULT NULL,
  `toAddress` varchar(255) DEFAULT NULL,
  `value` decimal(36,18) DEFAULT NULL,
  `contractAddress` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `fee` decimal(36,18) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `spendtrxfee`
--

DROP TABLE IF EXISTS `spendtrxfee`;
CREATE TABLE `spendtrxfee` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(20,5) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `TestAddressBook`
--

DROP TABLE IF EXISTS `TestAddressBook`;
CREATE TABLE `TestAddressBook` (
  `id` int NOT NULL,
  `address` varchar(512) NOT NULL,
  `label` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `TestAddresses`
--

DROP TABLE IF EXISTS `TestAddresses`;
CREATE TABLE `TestAddresses` (
  `id` int NOT NULL,
  `address` varchar(512) NOT NULL,
  `network` varchar(50) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `tontransfers`
--

DROP TABLE IF EXISTS `tontransfers`;
CREATE TABLE `tontransfers` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `contract_type` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `fee` decimal(18,8) DEFAULT '0.00000000',
  `network` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP,
  `type` varchar(10) DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `tontransfers1`
--

DROP TABLE IF EXISTS `tontransfers1`;
CREATE TABLE `tontransfers1` (
  `id` int NOT NULL,
  `hash` varchar(255) NOT NULL,
  `timestamp` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `TransactellerAddresses`
--

DROP TABLE IF EXISTS `TransactellerAddresses`;
CREATE TABLE `TransactellerAddresses` (
  `id` int NOT NULL,
  `address` varchar(255) NOT NULL,
  `network` varchar(50) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `transactellerlimits`
--

DROP TABLE IF EXISTS `transactellerlimits`;
CREATE TABLE `transactellerlimits` (
  `symbol` varchar(32) NOT NULL,
  `limit_value` double NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `trxtransactions`
--

DROP TABLE IF EXISTS `trxtransactions`;
CREATE TABLE `trxtransactions` (
  `hash` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `from` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `to` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `amount` decimal(20,8) NOT NULL,
  `contract_type` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `sent_to_telegram` tinyint(1) DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `usdttransactions`
--

DROP TABLE IF EXISTS `usdttransactions`;
CREATE TABLE `usdttransactions` (
  `id` int NOT NULL,
  `amount` bigint DEFAULT NULL,
  `hash` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `from` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `to` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `contract_id` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `timestamp` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `type` varchar(10) COLLATE utf8mb4_general_ci DEFAULT 'H'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `username` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `hashed_password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `two_fa_secret` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TOTP secret key (base32 encoded)',
  `two_fa_enabled` tinyint(1) DEFAULT '0' COMMENT 'Is 2FA enabled for this user',
  `backup_codes` json DEFAULT NULL COMMENT 'Recovery backup codes (hashed)',
  `role_id` int NOT NULL,
  `full_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `last_login` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `twofa_secret` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TOTP Secret Key برای 2FA',
  `twofa_enabled` tinyint(1) DEFAULT '0' COMMENT 'وضعیت فعال بودن 2FA',
  `twofa_backup_codes` json DEFAULT NULL COMMENT 'کدهای بازیابی 2FA',
  `twofa_enabled_at` timestamp NULL DEFAULT NULL COMMENT 'زمان فعال‌سازی 2FA',
  `twofa_last_used` timestamp NULL DEFAULT NULL COMMENT 'آخرین استفاده از 2FA',
  `twofa_required` tinyint(1) DEFAULT '0' COMMENT 'آیا 2FA برای این کاربر اجباری است (تنظیم شده توسط ادمین)',
  `twofa_required_by` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'شناسه ادمینی که 2FA را اجباری کرده',
  `twofa_required_at` timestamp NULL DEFAULT NULL COMMENT 'زمان اجباری شدن 2FA'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_activity_logs`
--

DROP TABLE IF EXISTS `user_activity_logs`;
CREATE TABLE `user_activity_logs` (
  `id` bigint NOT NULL,
  `user_id` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` json DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `success` tinyint(1) DEFAULT '1',
  `error_message` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_permissions`
--

DROP TABLE IF EXISTS `user_permissions`;
CREATE TABLE `user_permissions` (
  `id` int NOT NULL,
  `user_id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `permission_id` int NOT NULL,
  `is_granted` tinyint(1) DEFAULT '1',
  `granted_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `granted_by` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_sessions`
--

DROP TABLE IF EXISTS `user_sessions`;
CREATE TABLE `user_sessions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `jwt_token_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `last_activity` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `wallet_addresses`
--

DROP TABLE IF EXISTS `wallet_addresses`;
CREATE TABLE `wallet_addresses` (
  `id` int NOT NULL,
  `name` varchar(50) NOT NULL,
  `network` varchar(50) NOT NULL,
  `address` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `addressbook`
--
ALTER TABLE `addressbook`
  ADD PRIMARY KEY (`address`);

--
-- Indexes for table `announcements`
--
ALTER TABLE `announcements`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `title` (`title`);

--
-- Indexes for table `arbtransfers`
--
ALTER TABLE `arbtransfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `avax`
--
ALTER TABLE `avax`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `bch`
--
ALTER TABLE `bch`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `bnb`
--
ALTER TABLE `bnb`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `book`
--
ALTER TABLE `book`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_address` (`address`);

--
-- Indexes for table `bsctransactions`
--
ALTER TABLE `bsctransactions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `btc`
--
ALTER TABLE `btc`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `cardano`
--
ALTER TABLE `cardano`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `currency_limits`
--
ALTER TABLE `currency_limits`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_currency` (`currency`);

--
-- Indexes for table `doge`
--
ALTER TABLE `doge`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `eth`
--
ALTER TABLE `eth`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `ethspndwaltsmntr`
--
ALTER TABLE `ethspndwaltsmntr`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash_unique` (`hash`);

--
-- Indexes for table `ethtransactions`
--
ALTER TABLE `ethtransactions`
  ADD PRIMARY KEY (`ID`),
  ADD UNIQUE KEY `hash` (`hash`),
  ADD UNIQUE KEY `hash_2` (`hash`);

--
-- Indexes for table `eth_arb`
--
ALTER TABLE `eth_arb`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `Eth_op`
--
ALTER TABLE `Eth_op`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `exchange_excluded_symbols`
--
ALTER TABLE `exchange_excluded_symbols`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_exchange_symbol` (`exchange`,`symbol`),
  ADD KEY `idx_exchange` (`exchange`);

--
-- Indexes for table `failedtrxs`
--
ALTER TABLE `failedtrxs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `ftmtransfers`
--
ALTER TABLE `ftmtransfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `hugetransfer`
--
ALTER TABLE `hugetransfer`
  ADD PRIMARY KEY (`ID`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `hugetransfers1`
--
ALTER TABLE `hugetransfers1`
  ADD PRIMARY KEY (`ID`),
  ADD UNIQUE KEY `hash` (`hash`),
  ADD UNIQUE KEY `hash_2` (`hash`);

--
-- Indexes for table `hwtron`
--
ALTER TABLE `hwtron`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`,`contract_type`);

--
-- Indexes for table `ltc`
--
ALTER TABLE `ltc`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `matic`
--
ALTER TABLE `matic`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `matictransfers`
--
ALTER TABLE `matictransfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `mexc_delist_states`
--
ALTER TABLE `mexc_delist_states`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `month_name` (`month_name`),
  ADD KEY `idx_month_name` (`month_name`);

--
-- Indexes for table `monitored_addresses`
--
ALTER TABLE `monitored_addresses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_address_network` (`address`,`network`);

--
-- Indexes for table `optransfers`
--
ALTER TABLE `optransfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `name` (`name`);

--
-- Indexes for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_role_permission` (`role_id`,`permission_id`),
  ADD KEY `idx_role_id` (`role_id`),
  ADD KEY `idx_permission_id` (`permission_id`);

--
-- Indexes for table `SOL`
--
ALTER TABLE `SOL`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `sources`
--
ALTER TABLE `sources`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `spendeth`
--
ALTER TABLE `spendeth`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `spendFeeTable`
--
ALTER TABLE `spendFeeTable`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `spendfeetableeth`
--
ALTER TABLE `spendfeetableeth`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `spendtrxfee`
--
ALTER TABLE `spendtrxfee`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash_unique` (`hash`);

--
-- Indexes for table `TestAddressBook`
--
ALTER TABLE `TestAddressBook`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `address` (`address`);

--
-- Indexes for table `TestAddresses`
--
ALTER TABLE `TestAddresses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_test_network_address` (`network`,`address`),
  ADD KEY `idx_test_network` (`network`);

--
-- Indexes for table `tontransfers`
--
ALTER TABLE `tontransfers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `tontransfers1`
--
ALTER TABLE `tontransfers1`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `hash` (`hash`);

--
-- Indexes for table `TransactellerAddresses`
--
ALTER TABLE `TransactellerAddresses`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_network` (`network`),
  ADD KEY `idx_address` (`address`);

--
-- Indexes for table `transactellerlimits`
--
ALTER TABLE `transactellerlimits`
  ADD PRIMARY KEY (`symbol`);

--
-- Indexes for table `trxtransactions`
--
ALTER TABLE `trxtransactions`
  ADD PRIMARY KEY (`hash`,`contract_type`);

--
-- Indexes for table `usdttransactions`
--
ALTER TABLE `usdttransactions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_hash` (`hash`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD KEY `idx_username` (`username`),
  ADD KEY `idx_role_id` (`role_id`),
  ADD KEY `idx_is_active` (`is_active`),
  ADD KEY `idx_twofa_enabled` (`twofa_enabled`),
  ADD KEY `idx_twofa_secret` (`twofa_secret`),
  ADD KEY `idx_twofa_required` (`twofa_required`),
  ADD KEY `fk_twofa_required_by` (`twofa_required_by`),
  ADD KEY `idx_two_fa_enabled` (`two_fa_enabled`);

--
-- Indexes for table `user_activity_logs`
--
ALTER TABLE `user_activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_action` (`action`),
  ADD KEY `idx_created_at` (`created_at`),
  ADD KEY `idx_success` (`success`);

--
-- Indexes for table `user_permissions`
--
ALTER TABLE `user_permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_user_permission` (`user_id`,`permission_id`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_permission_id` (`permission_id`),
  ADD KEY `idx_is_granted` (`is_granted`);

--
-- Indexes for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_is_active` (`is_active`),
  ADD KEY `idx_expires_at` (`expires_at`),
  ADD KEY `idx_jwt_hash` (`jwt_token_hash`);

--
-- Indexes for table `wallet_addresses`
--
ALTER TABLE `wallet_addresses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_name` (`name`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `announcements`
--
ALTER TABLE `announcements`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `arbtransfers`
--
ALTER TABLE `arbtransfers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `avax`
--
ALTER TABLE `avax`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `bch`
--
ALTER TABLE `bch`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `bnb`
--
ALTER TABLE `bnb`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `book`
--
ALTER TABLE `book`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `bsctransactions`
--
ALTER TABLE `bsctransactions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `btc`
--
ALTER TABLE `btc`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `cardano`
--
ALTER TABLE `cardano`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `currency_limits`
--
ALTER TABLE `currency_limits`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `doge`
--
ALTER TABLE `doge`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `eth`
--
ALTER TABLE `eth`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ethspndwaltsmntr`
--
ALTER TABLE `ethspndwaltsmntr`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ethtransactions`
--
ALTER TABLE `ethtransactions`
  MODIFY `ID` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `eth_arb`
--
ALTER TABLE `eth_arb`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `Eth_op`
--
ALTER TABLE `Eth_op`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `exchange_excluded_symbols`
--
ALTER TABLE `exchange_excluded_symbols`
  MODIFY `id` int UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `failedtrxs`
--
ALTER TABLE `failedtrxs`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ftmtransfers`
--
ALTER TABLE `ftmtransfers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `hugetransfer`
--
ALTER TABLE `hugetransfer`
  MODIFY `ID` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `hugetransfers1`
--
ALTER TABLE `hugetransfers1`
  MODIFY `ID` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `hwtron`
--
ALTER TABLE `hwtron`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ltc`
--
ALTER TABLE `ltc`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `matic`
--
ALTER TABLE `matic`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `matictransfers`
--
ALTER TABLE `matictransfers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `mexc_delist_states`
--
ALTER TABLE `mexc_delist_states`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `monitored_addresses`
--
ALTER TABLE `monitored_addresses`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `optransfers`
--
ALTER TABLE `optransfers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `role_permissions`
--
ALTER TABLE `role_permissions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `SOL`
--
ALTER TABLE `SOL`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `spendeth`
--
ALTER TABLE `spendeth`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `spendFeeTable`
--
ALTER TABLE `spendFeeTable`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `spendfeetableeth`
--
ALTER TABLE `spendfeetableeth`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `spendtrxfee`
--
ALTER TABLE `spendtrxfee`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `TestAddressBook`
--
ALTER TABLE `TestAddressBook`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `TestAddresses`
--
ALTER TABLE `TestAddresses`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `tontransfers`
--
ALTER TABLE `tontransfers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `tontransfers1`
--
ALTER TABLE `tontransfers1`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `TransactellerAddresses`
--
ALTER TABLE `TransactellerAddresses`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `usdttransactions`
--
ALTER TABLE `usdttransactions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_activity_logs`
--
ALTER TABLE `user_activity_logs`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_permissions`
--
ALTER TABLE `user_permissions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `wallet_addresses`
--
ALTER TABLE `wallet_addresses`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD CONSTRAINT `role_permissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `role_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `users_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `users_ibfk_2` FOREIGN KEY (`twofa_required_by`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `user_activity_logs`
--
ALTER TABLE `user_activity_logs`
  ADD CONSTRAINT `user_activity_logs_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `user_permissions`
--
ALTER TABLE `user_permissions`
  ADD CONSTRAINT `user_permissions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD CONSTRAINT `user_sessions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
