pub mod adguard;
pub mod arr;
pub mod cup;
pub mod gatus;
pub mod immich;
pub mod jellyfin;
pub mod jellyseerr;
pub mod kuma;
pub mod multiscrobbler;
pub mod myspeed;
pub mod navidrome;
pub mod pihole;
pub mod qbittorrent;
pub mod speedtest;
pub mod wud;

pub use adguard::{AdGuardAction, AdGuardConfig, AdGuardItem, AdGuardSnapshot, AdGuardStat};
pub use arr::{ArrAction, ArrConfig, ArrItem, ArrSnapshot, ArrStat};
pub use cup::{CupConfig, CupItem, CupSnapshot};
pub use gatus::{GatusAction, GatusConfig, GatusItem, GatusSnapshot, GatusStat};
pub use immich::{ImmichAction, ImmichConfig, ImmichItem, ImmichSnapshot, ImmichStat};
pub use jellyfin::{JellyfinAction, JellyfinConfig, JellyfinItem, JellyfinSnapshot, JellyfinStat};
pub use jellyseerr::{
    JellyseerrAction, JellyseerrConfig, JellyseerrItem, JellyseerrSnapshot, JellyseerrStat,
};
pub use kuma::{KumaAction, KumaConfig, KumaItem, KumaSnapshot, KumaStat};
pub use multiscrobbler::{
    MultiScrobblerAction, MultiScrobblerConfig, MultiScrobblerItem, MultiScrobblerSnapshot,
    MultiScrobblerStat,
};
pub use myspeed::{MySpeedAction, MySpeedConfig, MySpeedItem, MySpeedSnapshot, MySpeedStat};
pub use navidrome::{NavidromeConfig, NavidromeItem, NavidromeSnapshot};
pub use pihole::{PiHoleAction, PiHoleConfig, PiHoleItem, PiHoleSnapshot, PiHoleStat};
pub use qbittorrent::{
    QbittorrentAction, QbittorrentConfig, QbittorrentItem, QbittorrentSnapshot, QbittorrentStat,
};
pub use speedtest::{
    SpeedtestAction, SpeedtestConfig, SpeedtestItem, SpeedtestSnapshot, SpeedtestStat,
};
pub use wud::{WudAction, WudConfig, WudItem, WudSnapshot, WudStat};
