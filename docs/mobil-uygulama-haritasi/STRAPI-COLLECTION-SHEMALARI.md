# STRAPI COLLECTION ŞEMALARI
**Proje:** tamirhanem (Strapi v4)
**Konum:** `Z:\my-strapi-v4-backend\src\api\*\content-types\*\schema.json`
**Toplam content type:** 69
**Tarih:** 2026-12-18

## Şema Listesi

### 1. Users (plugin::users-permissions.user)
**Dosya:** `api/Users/content-types/Users/schema.json` (doğrulanmadı - Strapi built-in)

### 2. appointment
**Dosya:** `api/appointment/content-types/appointment/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| vehicle | relation | api::vehicle.vehicle |
| service | relation | api::service.service |
| matchedDate | json | |
| status | enumeration | Tarih Belirlendi, Ön Onaylı, Beklemede, Onaylandı, İşlem Başladı, Araç Hazır, Tamamlama Bekleniyor, Reddedildi, Tamamlandı, İptal, Kullanıcı Gelmedi, Ödeme Bekliyor |
| note | string | |
| randevunotu | text | |
| vehicleCondition | json | |
| isUrgent | boolean | |
| attachments | media | |
| category | relation | api::category.category |
| offerDate | json | |
| offerPrice | float | |
| isOfferRequest | boolean | |
| offerStatus | enumeration | Teklif Bekliyor, Teklif Verildi, Ön Onaylı, Onaylandı, Reddedildi, Tamamlandı, İptal Edildi |
| availableDates | json | |
| preferredDateTime | datetime | |
| oldPrice | decimal | |
| oldOperations | text | |
| offeredBy | relation | api::service.service |
| vehicleDeliveryRequested | boolean | |
| pickupAddress | text | |
| pickupDate | string | |
| pickupTime | string | |
| pickupNote | text | |
| paymentMethod | enumeration | card, wallet |
| vehicleDeliveryStatus | enumeration | Beklemede, Onaylandı, Tamamlandı, İptal Edildi, Reddedildi |
| vehicleDeliveryPrice | decimal | |
| responseDeadlineNotified | boolean | |
| paymentCode | string | |
| faultDescription | text | |
| pastnote | text | |
| PaymentHistory | biginteger | |
| CompletedDate | date | |
| is_guaranteed | boolean | |
| depozito_amount | decimal | |
| transactions | relation | api::transaction.transaction |
| displayTitle | string | |
| userCompletionConfirmed | boolean | |
| serviceCompletionConfirmed | boolean | |
| locationBasedCompletionChecked | boolean | |
| autoCompletedAt | datetime | |
| completionMethod | enumeration | manual, automatic_location, automatic_timeout, both, no_show_forfeit, telafi_completed |
| fault_records | relation | api::fault-record.fault-record |
| vehicleDelivered | boolean | |
| vehicleDeliveredAt | datetime | |
| customerClaimedDelivery | boolean | |
| customerClaimedDeliveryAt | datetime | |
| estimatedCompletionTime | datetime | |
| duration_extended_minutes | integer | |
| duration_reminder_sent_at | datetime | |
| platform_kredi_servis_tutari | decimal | |
| platform_kredi_detay | json | |
| serviceStartedAt | datetime | |
| estimatedDuration | integer | |
| isQuickService | boolean | |
| poolOffers | json | |
| selected_services | json | |
| total_price | decimal | |
| total_duration | integer | |
| payment_status | enumeration | pending, paid, refunded, partial_refund, cancelled, no_show_pending, awaiting_completion, failed |
| applied_campaign | relation | api::wash-home-campaign.wash-home-campaign |
| discount_amount | decimal | |
| original_price | decimal | |
| campaign_type_applied | enumeration | first_wash, loyalty, happy_hours, vip_package, platform_loyalty, none |
| platform_loyalty_reward_used | boolean | |
| cancelReason | text | |
| cancelReasonKey | enumeration | wrong_datetime, service_closed, staff_unavailable, equipment_issue, emergency, customer_request, plans_changed, vehicle_issue, found_alternative, financial, other, service_no_response |
| customer_preferred_slots | json | |
| service_proposed_slot | json | |
| date_proposal_count | integer | |
| new_date_requested_at | datetime | |
| attendance_notice_at | datetime | |
| cancelled_from_status | string | |
| cancelledBy | enumeration | user, service, system |
| cancelledAt | datetime | |
| cancelChoice | enumeration | wallet_refund, free_rebooking, card_refund |
| commission_rate | decimal | |
| commission_amount | decimal | |
| wallet_discount | decimal | |
| service_responded_at | datetime | |
| hidden_by_user | boolean | |
| archived_by_user | boolean | |
| archived_by_service | boolean | |
| hidden_by_service | boolean | |
| noShowMarkedAt | datetime | |
| late_cancel_free_rebook_at | datetime | |
| noShowPaymentDeadline | datetime | |
| vehicleReadyAt | datetime | |
| refundPercentage | integer | |
| isNoShowReplacement | boolean | |
| noshow_discount | decimal | |
| noshow_free_services | json | |
| replacedByAppointment | relation | api::appointment.appointment |
| createdFromAppointment | relation | api::appointment.appointment |
| refund_status | enumeration | eligible, requested, completed, unavailable |
| refund_method | enumeration | card, wallet |
| refund_requested_at | datetime | |
| refund_completed_at | datetime | |
| free_rebook_used | boolean | schema.json:546 |
| free_rebook_deadline | datetime | schema.json:551 |
| noshow_chain_id | string | schema.json:555 |
| noshow_rebook_generation | integer | schema.json:559 |
| customerReportedInProgress | boolean | schema.json:564 |
| customerReportedAt | datetime | schema.json:569 |
| vehicleReceivedAt | datetime | schema.json:573 |
| issueReportedAt | datetime | schema.json:577 |
| katilim_durumu | enumeration | none, katilacak, gecikmeli; schema.json:581 |
| katilim_bildirim_zamani | datetime | schema.json:591 |
| gecikme_suresi_dk | integer | schema.json:595 |
| gecikme_bildirim_zamani | datetime | schema.json:600 |
| nomupay_payment_id | string | schema.json:604 |
| nomupay_authorization_id | string | schema.json:608 |
| nomupay_incremental_auth_id | string | schema.json:612 |
| uninsured_acknowledged | boolean | schema.json:616 |
| uninsured_acknowledged_at | datetime | schema.json:620 |
| distance_contract_accepted | boolean | schema.json:623 |
| distance_contract_version | string | schema.json:627 |
| distance_contract_accepted_at | datetime | schema.json:630 |
| service_is_insured_snapshot | boolean | schema.json:633 |
| consent_ip | string | schema.json:637 |
| consent_user_agent | string | schema.json:640 |
| guarantee_payment_method | enumeration | card, wallet; schema.json:643 |
| issueDescription | text | schema.json:651 |
| issueStatus | enumeration | none, open, under_review, resolved, rejected; schema.json:655 |
| issueSupportTicket | relation | oneToOne api::support-ticket.support-ticket; schema.json:667 |
| is_lead_gen | boolean | schema.json:672 |
| noshow_reject_count | integer | schema.json:677 |
| noshow_service_cancel_count | integer | schema.json:682 |
| noshow_transfer_eligible | boolean | schema.json:687 |
| noshow_transfer_credit | decimal | schema.json:692 |
| noShowReviewPending | boolean | schema.json:696 |
| noshow_service_only | boolean | schema.json:701 |
| noshow_refund_status | enumeration | processing, completed, manual; schema.json:706 |
| noshow_refund_amount | decimal | schema.json:715 |
| noshow_service_failure | boolean | schema.json:719 |
| noshow_reversed_credit_amount | decimal | schema.json:724 |
| noshow_refund_error | string | schema.json:730 |
| card_payment_reference | string | benzersiz; schema.json:734 |
| technician | relation | manyToOne api::technician.technician; schema.json:740 |

### 3. vehicle
**Dosya:** `api/vehicle/content-types/vehicle/schema.json`
| Alan | Tip | Not |
|---|---|---|
| brand | string | |
| model | string | |
| plate | string | |
| year | integer | |
| user | relation | plugin::users-permissions.user |
| mileage | biginteger | |
| last_maintenance_mileage | biginteger | |
| inspection_date | date | |
| mtv_date | date | |
| insurance_date | date | |
| maintenance_date | date | |
| fuelType | string | |
| appointments | relation | api::appointment.appointment |
| isVerified | boolean | |
| countryCode | string | |
| registrationDocument | media | |
| isForeign | boolean | |
| vehicleImage | media | |
| paket | string | |

### 4. service
**Dosya:** `api/service/content-types/service/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı - büyük şema) | | |

### 5. wallet
**Dosya:** `api/wallet/content-types/wallet/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| balance | decimal | |
| held_balance | decimal | |
| currency | string | |
| last_updated | datetime | |

### 6. transaction
**Dosya:** `api/transaction/content-types/transaction/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| appointment | relation | api::appointment.appointment |
| amount | decimal | |
| status | enumeration | |
| type | enumeration | |
| direction | enumeration | |
| provider | enumeration | |
| provider_transaction_id | string | |
| payment_method_details | text | |
| notes | text | |

### 7. campaign
**Dosya:** `api/campaign/content-types/campaign/schema.json`
| Alan | Tip | Not |
|---|---|---|
| title | text | |
| description | text | |
| campaign_code | string | |
| campaign_image | media | |
| terms_conditions | richtext | |
| start_date | datetime | |
| end_date | datetime | |
| campaign_category | enumeration | |
| service_type_filter | enumeration | |
| display_order | biginteger | |
| service | relation | api::service.service |
| discount_percentage | integer | |
| visibility_type | enumeration | |
| target_scope_all | boolean | |
| target_scope_vehicles | json | |
| views | integer | |
| clicks | integer | |
| is_active | boolean | |

### 8. wash-home-campaign
**Dosya:** `api/wash-home-campaign/content-types/wash-home-campaign/schema.json`
| Alan | Tip | Not |
|---|---|---|
| campaign_type | enumeration | |
| title | string | |
| label | string | |
| subtitle | string | |
| description | text | |
| icon | enumeration | |
| gradient_start_color | string | |
| gradient_end_color | string | |
| service | relation | api::service.service |
| story_images | media | |
| thumbnail_image | media | |
| discount_type | enumeration | |
| discount_value | decimal | |
| loyalty_wash_count | integer | |
| happy_hours_days | json | |
| happy_hours_start | time | |
| happy_hours_end | time | |
| package_services | json | |
| package_original_price | decimal | |
| package_discount_price | decimal | |
| applicable_car_wash_services | json | |
| applicable_vehicle_types | json | |
| min_order_amount | decimal | |
| max_discount_amount | decimal | |
| usage_limit_per_user | integer | |
| total_usage_limit | integer | |
| current_usage_count | integer | |
| start_date | datetime | |
| end_date | datetime | |
| is_active | boolean | |
| display_order | integer | |
| views | integer | |
| clicks | integer | |
| conversions | integer | |
| terms_conditions | text | |
| story_background_key | string | |
| story_overlay_color | string | |
| story_font_color | enumeration | |

### 9. notification
**Dosya:** `api/notification/content-types/notification/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 10. rating
**Dosya:** `api/rating/content-types/rating/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 11. customer-review
**Dosya:** `api/customer-review/content-types/customer-review/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 12. question
**Dosya:** `api/question/content-types/question/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 13. support-conversation
**Dosya:** `api/support-conversation/content-types/support-conversation/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 14. message
**Dosya:** `api/message/content-types/message/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 15. technician
**Dosya:** `api/technician/content-types/technician/schema.json`
| Alan | Tip | Not |
|---|---|---|
| name | string | |
| age | integer | |
| experience | integer | |
| service | relation | api::service.service |
| expertise | string | |
| phone | biginteger | |
| aktif | boolean | |
| user | relation | plugin::users-permissions.user |

### 16. saat-kapatma
**Dosya:** `api/saat-kapatma/content-types/saat-kapatma/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 17. service-pricing
**Dosya:** `api/service-pricing/content-types/service-pricing/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 18. service-discount
**Dosya:** `api/service-discount/content-types/service-discount/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 19. service-user-wash-count
**Dosya:** `api/service-user-wash-count/content-types/service-user-wash-count/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 20. user-loyalty
**Dosya:** `api/user-loyalty/content-types/user-loyalty/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| totalAppointments | integer | |
| confirmedAppointments | integer | |
| completedAppointments | integer | |
| cancelledAppointments | integer | |
| attendanceRate | decimal | |
| totalQuotes | integer | |
| acceptedQuotes | integer | |
| conversionRate | decimal | |
| avgResponseTime | integer | |
| currentMilestone | integer | |
| totalRewardsEarned | integer | |
| totalRewardsUsed | integer | |
| availableRewards | integer | |
| trustScore | integer | |
| trust_penalty_pool | decimal | |
| memberSince | datetime | |
| totalSpent | decimal | |
| walletBalance | decimal | |
| totalRatings | integer | |
| customerReviewCount | integer | |
| customerReviewAvgRating | decimal | |
| badges | component | |

### 21. platform-loyalty
**Dosya:** `api/platform-loyalty/content-types/platform-loyalty/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 22. referral
**Dosya:** `api/referral/content-types/referral/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 23. weather
**Dosya:** `api/weather/content-types/weather/schema.json`
| Alan | Tip | Not |
|---|---|---|
| city | string | |
| temperature | decimal | |
| feelsLike | decimal | |
| humidity | integer | |
| windSpeed | decimal | |
| weatherCode | integer | |
| weatherDescription | string | |
| weatherIcon | string | |
| isGoodForWash | boolean | |
| washRecommendation | text | |
| washMessageTitle | string | |
| washMessageSubtitle | string | |
| washButtonText | string | |
| precipitationProbability | integer | |
| uvIndex | decimal | |
| lastUpdated | datetime | |
| forecast | json | |
| recommendedServices | json | |

### 24. arac-dataveri
**Dosya:** `api/arac-dataveri/content-types/arac-dataveri/schema.json`
| Alan | Tip | Not |
|---|---|---|
| brand | string | schema.json:14 |
| model | string | schema.json:17 |
| full_model | string | schema.json:20 |
| paket | string | schema.json:23 |

### 25. arac-plaka
**Dosya:** `api/arac-plaka/content-types/arac-plaka/schema.json`
| Alan | Tip | Not |
|---|---|---|
| plaka | string | zorunlu; benzersiz; schema.json:13 |
| owner_phone | string | zorunlu; schema.json:18 |
| owner_name | string | schema.json:22 |
| owner_email | email | schema.json:25 |
| is_active | boolean | schema.json:28 |
| kvkk_consent | boolean | schema.json:32 |
| kvkk_consent_date | datetime | schema.json:36 |

### 26. article
**Dosya:** `api/article/content-types/article/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 27. available-date
**Dosya:** `api/available-date/content-types/available-date/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 28. bolge-bekleme
**Dosya:** `api/bolge-bekleme/content-types/bolge-bekleme/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 29. cart-item
**Dosya:** `api/cart-item/content-types/cart-item/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| external_product_id | string | |
| product_data | json | |
| quantity | integer | |
| unit_price | decimal | |
| commission_rate | decimal | |
| final_price | decimal | |
| vehicle_info | string | |
| created_att | datetime | |

### 30. category
**Dosya:** `api/category/content-types/category/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 31. conversation
**Dosya:** `api/conversation/content-types/conversation/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | oneToOne plugin::users-permissions.user; schema.json:15 |
| service | relation | oneToOne api::service.service; schema.json:20 |
| type | enumeration | pre-offer, offer-appointment; schema.json:25 |
| messages | relation | oneToMany api::message.message; schema.json:32 |

### 32. customer-debt
**Dosya:** `api/customer-debt/content-types/customer-debt/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 33. distance-matrix
**Dosya:** `api/distance-matrix/content-types/distance-matrix/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 34. faq
**Dosya:** `api/faq/content-types/faq/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 35. fault-record
**Dosya:** `api/fault-record/content-types/fault-record/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 36. favorite
**Dosya:** `api/favorite/content-types/favorite/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 37. financial-report
**Dosya:** `api/financial-report/content-types/financial-report/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 38. geri-cagirma
**Dosya:** `api/geri-cagirma/content-types/geri-cagirma/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 39. guest-auth
**Dosya:** `api/guest-auth/content-types/guest-auth/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 40. hizmet-bekleme
**Dosya:** `api/hizmet-bekleme/content-types/hizmet-bekleme/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 41. home-page-slider
**Dosya:** `api/home-page-slider/content-types/home-page-slider/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 42. icerik-bildirimi
**Dosya:** `api/icerik-bildirimi/content-types/icerik-bildirimi/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 43. inventory
**Dosya:** `api/inventory/content-types/inventory/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 44. invoice
**Dosya:** `api/invoice/content-types/invoice/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 45. ipucu
**Dosya:** `api/ipucu/content-types/ipucu/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 46. kronik-sorun
**Dosya:** `api/kronik-sorun/content-types/kronik-sorun/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 47. kullanici-engeli
**Dosya:** `api/kullanici-engeli/content-types/kullanici-engeli/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 48. legal-document
**Dosya:** `api/legal-document/content-types/legal-document/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 49. merchant
**Dosya:** `api/merchant/content-types/merchant/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 50. merchant-kyc-document
**Dosya:** `api/merchant-kyc-document/content-types/merchant-kyc-document/schema.json`
| Alan | Tip | Not |
|---|---|---|
| merchant | relation | manyToOne api::merchant.merchant; zorunlu; schema.json:15 |
| document_type | enumeration | vergi_levhasi, imza_sirkuleri, ticaret_sicil, kimlik_on, kimlik_arka, iban_belgesi, faaliyet_belgesi, diger; zorunlu; schema.json:22 |
| file | media | zorunlu; schema.json:36 |
| nomupay_uploaded | boolean | schema.json:42 |
| nomupay_document_id | string | schema.json:47 |
| upload_date | datetime | schema.json:51 |
| status | enumeration | pending, approved, rejected; schema.json:54 |
| rejection_reason | text | schema.json:59 |

### 51. obd-code
**Dosya:** `api/obd-code/content-types/obd-code/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 52. order
**Dosya:** `api/order/content-types/order/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 53. otp
**Dosya:** `api/otp/content-types/otp/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 54. park-mesaji
**Dosya:** `api/park-mesaji/content-types/park-mesaji/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 55. part-tracking
**Dosya:** `api/part-tracking/content-types/part-tracking/schema.json`
| Alan | Tip | Not |
|---|---|---|
| part_name | string | |
| part_code | string | |
| status | enumeration | |
| order_date | date | |
| expected_arrival | date | |
| actual_arrival | date | |
| tracking_number | string | |
| supplier | string | |
| notes | text | |
| appointment | relation | api::appointment.appointment |

### 56. password-recovery
**Dosya:** `api/password-recovery/content-types/password-recovery/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 57. payment
**Dosya:** `api/payment/content-types/payment/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 58. payout
**Dosya:** `api/payout/content-types/payout/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 59. pending-payment
**Dosya:** `api/pending-payment/content-types/pending-payment/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 60. platform-kredi-fiyati
**Dosya:** `api/platform-kredi-fiyati/content-types/platform-kredi-fiyati/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 61. push-token
**Dosya:** `api/push-token/content-types/push-token/schema.json`
| Alan | Tip | Not |
|---|---|---|
| token | text | zorunlu; benzersiz; schema.json:14 |
| userId | string | zorunlu; schema.json:19 |
| platform | enumeration | ios, android; zorunlu; schema.json:23 |
| deviceInfo | json | schema.json:31 |
| isActive | boolean | schema.json:34 |
| lastUsed | date | schema.json:38 |

### 62. quote
**Dosya:** `api/quote/content-types/quote/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 63. randevu-hesaplasma
**Dosya:** `api/randevu-hesaplasma/content-types/randevu-hesaplasma/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 64. remote-config
**Dosya:** `api/remote-config/content-types/remote-config/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 65. risk-event
**Dosya:** `api/risk-event/content-types/risk-event/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 66. sarj-istasyonlari
**Dosya:** `api/sarj-istasyonlari/content-types/sarj-istasyonlari/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 67. service-category-pricing
**Dosya:** `api/service-category-pricing/content-types/service-category-pricing/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 68. servis-islem-gecikmesi
**Dosya:** `api/servis-islem-gecikmesi/content-types/servis-islem-gecikmesi/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 69. statistic
**Dosya:** `api/statistic/content-types/statistic/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 70. tamirhanem
**Dosya:** `api/tamirhanem/content-types/tamirhanem/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 71. teslim-anlasmazligi
**Dosya:** `api/teslim-anlasmazligi/content-types/teslim-anlasmazligi/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 72. tire-research
**Dosya:** `api/tire-research/content-types/tire-research/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 73. user-consent
**Dosya:** `api/user-consent/content-types/user-consent/schema.json`
| Alan | Tip | Not |
|---|---|---|
| user | relation | plugin::users-permissions.user |
| consent_type | enumeration | |
| document_version | string | |
| accepted | boolean | |
| accepted_at | datetime | |
| ip | string | |
| user_agent | string | |
| withdrawn_at | datetime | |
| appointment | relation | api::appointment.appointment |
| metadata | json | |

### 74. vehicle-analysis
**Dosya:** `api/vehicle-analysis/content-types/vehicle-analysis/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 75. vehicle-comparison
**Dosya:** `api/vehicle-comparison/content-types/vehicle-comparison/schema.json`
| Alan | Tip | Not |
|---|---|---|
| brand1 | string | |
| model1 | string | |
| year1 | integer | |
| brand2 | string | |
| model2 | string | |
| year2 | integer | |

### 76. vehicle-validation
**Dosya:** `api/vehicle-validation/content-types/vehicle-validation/schema.json`
| Alan | Tip | Not |
|---|---|---|
| brand | string | |
| model | string | |
| year | integer | |
| valid | boolean | |
| production_start | integer | |
| production_end | integer | |
| message | text | |

### 77. waitinglist
**Dosya:** `api/waitinglist/content-types/waitinglist/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 78. web-guest-booking
**Dosya:** `api/web-guest-booking/content-types/web-guest-booking/schema.json`
| Alan | Tip | Not |
|---|---|---|
| (detay doğrulanmadı) | | |

### 79. wash-home-campaign (duplicate)
**Dosya:** `api/wash-home-campaign/content-types/wash-home-campaign/schema.json`
(Bkz. #8)

### 80. weather (duplicate)
**Dosya:** `api/weather/content-types/weather/schema.json`
(Bkz. #23)

### 81. support-ticket
**Dosya:** `api/support-ticket/content-types/support-ticket/schema.json`
| Alan | Tip | Not |
|---|---|---|
| category | enumeration | technical, payment, account, appointment, other; zorunlu; schema.json:15 |
| subject | string | zorunlu; schema.json:26 |
| conversation | json | schema.json:30 |
| message | text | schema.json:34 |
| adminResponse | text | schema.json:37 |
| lastMessageBy | enumeration | user, admin; schema.json:40 |
| status | enumeration | pending, in-progress, resolved, closed; schema.json:48 |
| user | relation | manyToOne plugin::users-permissions.user; schema.json:58 |
| attachment | media | schema.json:63 |
| priority | enumeration | low, medium, high, urgent; schema.json:72 |
| ticketId | string | schema.json:82 |
| hasUnreadAdminMessage | boolean | schema.json:85 |
| appointment | relation | manyToOne api::appointment.appointment; schema.json:89 |
| service | relation | manyToOne api::service.service; schema.json:94 |
| risk_event | relation | oneToOne api::risk-event.risk-event; schema.json:99 |
| dispute_type | enumeration | service_quality, payment, off_platform_payment, no_show, other; schema.json:104 |

## Özet

| Yerel API şemalarının kapsamı | Content Type Sayısı |
|---|---|
| Alan adları ve türleri kaynakla eşleşen alan tablosu | 20 |
| Bu belgede tam alan tablosu olmayan API şeması | 49 |
| **Yerel `src/api` altında bulunan `schema.json` toplamı** | **69** |

Başlık sayısı şema sayısı değildir: tekrarlar, yerel API dışında kalan veya dosyası bulunmayan başlıklar toplama dahil edilmez. Alan tabloları Strapi’nin otomatik alanlarını değil, `attributes` bölümünü kapsar.

## Doğrulanamayanlar

| Content Type | Neden |
|---|---|
| service | Büyük şema, detay okunmadı |
| notification | Detay okunmadı |
| rating | Detay okunmadı |
| customer-review | Detay okunmadı |
| question | Detay okunmadı |
| support-conversation | Detay okunmadı |
| message | Detay okunmadı |
| saat-kapatma | Detay okunmadı |
| service-pricing | Detay okunmadı |
| service-discount | Detay okunmadı |
| service-user-wash-count | Detay okunmadı |
| platform-loyalty | Detay okunmadı |
| referral | Detay okunmadı |
| article | Detay okunmadı |
| available-date | Detay okunmadı |
| bolge-bekleme | Detay okunmadı |
| category | Detay okunmadı |
| customer-debt | Detay okunmadı |
| distance-matrix | Detay okunmadı |
| faq | Detay okunmadı |
| fault-record | Detay okunmadı |
| favorite | Detay okunmadı |
| financial-report | Detay okunmadı |
| geri-cagirma | Detay okunmadı |
| guest-auth | Detay okunmadı |
| hizmet-bekleme | Detay okunmadı |
| home-page-slider | Detay okunmadı |
| icerik-bildirimi | Detay okunmadı |
| inventory | Detay okunmadı |
| invoice | Detay okunmadı |
| ipucu | Detay okunmadı |
| kronik-sorun | Detay okunmadı |
| kullanici-engeli | Detay okunmadı |
| legal-document | Detay okunmadı |
| merchant | Detay okunmadı |
| obd-code | Detay okunmadı |
| order | Detay okunmadı |
| otp | Detay okunmadı |
| park-mesaji | Detay okunmadı |
| password-recovery | Detay okunmadı |
| payment | Detay okunmadı |
| payout | Detay okunmadı |
| pending-payment | Detay okunmadı |
| platform-kredi-fiyati | Detay okunmadı |
| quote | Detay okunmadı |
| randevu-hesaplasma | Detay okunmadı |
| remote-config | Detay okunmadı |
| risk-event | Detay okunmadı |
| sarj-istasyonlari | Detay okunmadı |
| service-category-pricing | Detay okunmadı |
| servis-islem-gecikmesi | Detay okunmadı |
| statistic | Detay okunmadı |
| tamirhanem | Detay okunmadı |
| teslim-anlasmazligi | Detay okunmadı |
| tire-research | Detay okunmadı |
| vehicle-analysis | Detay okunmadı |
| waitinglist | Detay okunmadı |
| web-guest-booking | Detay okunmadı |